import 'package:dio/dio.dart';

import '../models/acceso.dart';
import '../models/gimnasio.dart';
import '../models/suscripcion.dart';
import 'api_client.dart';
import '../models/gimnasio_detalle.dart';
import '../models/historial.dart';

/// Peticiones de la app del socio (rutas /api/movil/... de la API).
class MovilService {
  final ApiClient api;
  MovilService(this.api);

  /// GET /api/movil/mi-suscripcion (necesita el token).
  Future<EstadoSuscripcion> miSuscripcion() async {
    try {
      final r = await api.dio.get('/movil/mi-suscripcion');
      return EstadoSuscripcion.fromJson(r.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// Foto de perfil: lee el campo fotoUrl de mi-suscripcion (null si no tiene foto).
  Future<String?> fotoPerfil() async {
    try {
      final r = await api.dio.get('/movil/mi-suscripcion');
      final data = r.data as Map<String, dynamic>;
      return data['fotoUrl'] as String?;
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/movil/foto-perfil (multipart, campo "foto").
  /// Regresa la nueva URL de la foto.
  Future<String?> subirFotoPerfil(String rutaArchivo) async {
    try {
      final nombre = rutaArchivo.split(RegExp(r'[\\/]')).last;
      final form = FormData.fromMap({
        'foto': await MultipartFile.fromFile(rutaArchivo, filename: nombre),
      });
      final r = await api.dio.post('/movil/foto-perfil', data: form);
      final data = r.data as Map<String, dynamic>;
      return data['fotoUrl'] as String?;
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// GET /api/movil/planes (no necesita token).
  Future<List<Plan>> planes() async {
    try {
      final r = await api.dio.get('/movil/planes');
      return (r.data as List)
          .map((p) => Plan.fromJson(p as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/movil/suscripcion
  /// Body: { "idPlan": 2, "metodo": "tarjeta" | "transferencia" | "efectivo" }
  /// Regresa el mensaje de la API, por ejemplo "Plan Plus activado".
  Future<String> contratar({
    required int idPlan,
    required String metodo,
  }) async {
    try {
      final r = await api.dio.post(
        '/movil/suscripcion',
        data: {'idPlan': idPlan, 'metodo': metodo},
      );
      final data = r.data as Map<String, dynamic>;
      return data['mensaje'] as String? ?? 'Plan activado';
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// GET /api/movil/gimnasios?buscar=&categoria=&lat=&lng=
  /// Si mandas lat y lng, la API regresa distanciaKm y ordena por cercanía.
  Future<List<GimnasioResumen>> gimnasios({
    String? buscar,
    String? categoria,
    double? lat,
    double? lng,
  }) async {
    try {
      final query = <String, dynamic>{};
      if (buscar != null && buscar.trim().isNotEmpty) {
        query['buscar'] = buscar.trim();
      }
      if (categoria != null) query['categoria'] = categoria;
      if (lat != null && lng != null) {
        query['lat'] = lat;
        query['lng'] = lng;
      }
      final r = await api.dio.get('/movil/gimnasios', queryParameters: query);
      return (r.data as List)
          .map((g) => GimnasioResumen.fromJson(g as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// GET /api/movil/gimnasios/{id}
  Future<GimnasioDetalle> detalleGimnasio(int id) async {
    try {
      final r = await api.dio.get('/movil/gimnasios/$id');
      return GimnasioDetalle.fromJson(r.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// GET /api/movil/gimnasios/{id}/inventario
  Future<List<GrupoInventario>> inventario(int id) async {
    try {
      final r = await api.dio.get('/movil/gimnasios/$id/inventario');
      return (r.data as List)
          .map((g) => GrupoInventario.fromJson(g as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/movil/acceso
  /// Body: { "codigo": "texto del QR" }. Regresa si se permite el paso y por qué.
  Future<ResultadoAcceso> entrar(String codigo) async {
    try {
      final r = await api.dio.post('/movil/acceso', data: {'codigo': codigo});
      return ResultadoAcceso.fromJson(r.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/movil/salida
  /// Body: { "codigo": "texto del QR" }. Regresa si la salida quedó registrada.
  Future<ResultadoAcceso> salir(String codigo) async {
    try {
      final r = await api.dio.post('/movil/salida', data: {'codigo': codigo});
      return ResultadoAcceso.fromJson(r.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/movil/prueba. tipo: "visita" (2 días, entra) o "app" (10 días, solo ver la app).
  Future<String> activarPrueba(String tipo) async {
    try {
      final r = await api.dio.post('/movil/prueba', data: {'tipo': tipo});
      final data = r.data as Map<String, dynamic>;
      return data['mensaje'] as String? ?? 'Prueba activada';
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// Visitas del cliente, las más recientes primero.
  Future<List<ItemHistorial>> historial() async {
    final r = await api.dio.get('/movil/mi-historial');
    final lista = (r.data as List).cast<Map<String, dynamic>>();
    return lista.map(ItemHistorial.fromJson).toList();
  }

  /// POST /api/movil/gimnasios/:id/resena
  /// Body: { "calificacion": 1 a 5, "comentario": "..." (opcional) }
  /// Solo deja calificar gimnasios que ya visitaste.
  Future<void> calificarGimnasio({
    required int idGimnasio,
    required int calificacion,
    String? comentario,
  }) async {
    try {
      await api.dio.post('/movil/gimnasios/$idGimnasio/resena', data: {
        'calificacion': calificacion,
        if (comentario != null && comentario.trim().isNotEmpty)
          'comentario': comentario.trim(),
      });
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }
}