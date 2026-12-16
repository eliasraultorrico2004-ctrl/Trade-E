/** Reglas del catálogo: normalización, límites, referencias y carga de imágenes. No confía en la tienda ni en reservas enviadas por el navegador. */
import { createHash } from 'node:crypto';
import {
  CATALOG_LIMITS,
  PRODUCT_ILLUSTRATIONS,
  CatalogQuery,
  ImageUpload,
  ProductWrite,
  ProductUpdate,
  SellerCatalog,
} from '@trade-e/contracts';
import { ApiFailure } from '../../core/failure.js';
import { CatalogRepository, SearchCriteria } from './catalog.repository.js';

/** Servicio de aplicación que mantiene las validaciones fuera de los controladores HTTP. */
export class CatalogService {
  /** @param repository Persistencia parametrizada de catálogo y medios. */
  constructor(readonly repository: CatalogRepository) {}

  /**
   * Interpreta números de la URL sin truncar decimales ni aceptar valores ilimitados.
   * @param query Criterios que superaron la validación del esquema HTTP.
   * @returns Filtros con límites y valores predeterminados.
   * @throws ApiFailure 400 para intervalos invertidos o números fuera del alcance.
   */
  criteria(query: CatalogQuery): SearchCriteria {
    const integer = (text: string | undefined, fallback: number, maximum: number): number => {
      const value = text === undefined ? fallback : Number(text);
      if (!Number.isSafeInteger(value) || value < 0 || value > maximum)
        throw new ApiFailure(400, 'INVALID_FILTER', 'Revisa los valores de los filtros.');
      return value;
    };
    const min =
      query.minPriceCents === undefined
        ? null
        : integer(query.minPriceCents, 0, CATALOG_LIMITS.priceCents);
    const max =
      query.maxPriceCents === undefined
        ? null
        : integer(query.maxPriceCents, 0, CATALOG_LIMITS.priceCents);
    const page = integer(query.page, 1, 1_000_000);
    const pageSize = integer(query.pageSize, CATALOG_LIMITS.pageSize, CATALOG_LIMITS.maxPageSize);
    if (!page || !pageSize || (min !== null && max !== null && min > max))
      throw new ApiFailure(400, 'INVALID_FILTER', 'Revisa la página o el intervalo de precios.');
    return {
      q: query.q?.trim() ?? '',
      category: query.category ?? '',
      store: query.store ?? '',
      min,
      max,
      sort: query.sort ?? 'default',
      page,
      pageSize,
    };
  }

  /**
   * @param input Campos validados por JSON Schema.
   * @returns Datos sin espacios exteriores ni URLs de imágenes arbitrarias.
   */
  normalize(input: ProductWrite): ProductWrite {
    const name = input.name.trim();
    const description = input.description.trim();
    if (!name || !description)
      throw new ApiFailure(
        400,
        'INVALID_PRODUCT',
        'El nombre y la descripción deben contener texto.',
      );
    if (
      !(PRODUCT_ILLUSTRATIONS as readonly string[]).includes(input.imagePath) &&
      !/^\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        input.imagePath,
      )
    )
      throw new ApiFailure(
        400,
        'INVALID_IMAGE',
        'Selecciona una ilustración o carga una imagen de tu tienda.',
      );
    return { ...input, name, description };
  }

  /**
   * @param storeId Tienda autenticada.
   * @param query Filtros propios.
   * @returns Página con el contexto operativo propio.
   */
  async sellerList(storeId: string, query: CatalogQuery): Promise<SellerCatalog> {
    const [page, store] = await Promise.all([
      this.repository.list(this.criteria(query), storeId),
      this.repository.sellerStore(storeId),
    ]);
    if (!store)
      throw new ApiFailure(403, 'STORE_REQUIRED', 'No se encontró la tienda de tu cuenta.');
    return { ...page, store };
  }

  /**
   * @param id Publicación.
   * @param storeId Tienda autenticada.
   * @param input Revisión y campos nuevos.
   * @returns Edición normalizada y persistida.
   */
  update(id: string, storeId: string, input: ProductUpdate) {
    return this.repository.update(id, storeId, {
      ...this.normalize(input),
      expectedVersion: input.expectedVersion,
    });
  }

  /**
   * Persiste una imagen raster acotada y con cabecera coherente con su tipo.
   * No ejecuta SVG ni conserva nombres de archivo proporcionados por el cliente.
   * @param storeId Tienda autenticada, propietaria de la imagen.
   * @param upload Tipo y bytes codificados en base64 canónico.
   * @returns Ruta interna de la imagen para el formulario y la publicación.
   * @throws ApiFailure 400 para contenido inválido o 413 al superar dos MiB.
   */
  async upload(storeId: string, upload: ImageUpload): Promise<{ imagePath: string }> {
    const bytes = Buffer.from(upload.base64, 'base64');
    if (!bytes.length || bytes.toString('base64') !== upload.base64)
      throw new ApiFailure(400, 'INVALID_IMAGE', 'El archivo no contiene una imagen válida.');
    if (bytes.length > CATALOG_LIMITS.imageBytes)
      throw new ApiFailure(413, 'IMAGE_TOO_LARGE', 'La imagen debe ocupar como máximo 2 MiB.');
    const png =
      bytes.length >= 33 &&
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      bytes.toString('ascii', 12, 16) === 'IHDR';
    const jpeg =
      bytes.length >= 4 &&
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255 &&
      bytes[bytes.length - 2] === 255 &&
      bytes[bytes.length - 1] === 217;
    const webp =
      bytes.length >= 20 &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP' &&
      bytes.readUInt32LE(4) === bytes.length - 8;
    const detected = png ? 'image/png' : jpeg ? 'image/jpeg' : webp ? 'image/webp' : null;
    if (!detected || detected !== upload.contentType)
      throw new ApiFailure(
        400,
        'INVALID_IMAGE',
        'La cabecera del archivo no coincide con PNG, JPEG o WebP.',
      );
    const id = await this.repository.saveImage(
      storeId,
      detected,
      bytes,
      createHash('sha256').update(bytes).digest('hex'),
    );
    return { imagePath: `/api/media/${id}` };
  }
}
