/** Acceso HTTP a la información pública de la plataforma, separado de los componentes de presentación. */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PlatformInfo } from '@trade-e/contracts';

/** Servicio sin caché propia; la página decide cuándo solicitar y cómo mostrar los estados. */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly http = inject(HttpClient);

  /**
   * Consulta las tiendas activas y la configuración pública de la demostración.
   * @returns Observable de una respuesta o un error HTTP; no expone configuración privada.
   */
  getInfo(): Observable<PlatformInfo> {
    return this.http.get<PlatformInfo>('/api/platform');
  }
}
