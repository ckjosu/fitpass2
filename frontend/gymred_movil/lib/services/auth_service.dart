import '../models/usuario.dart';
import 'api_client.dart';

/// Peticiones de autenticación (rutas /api/auth/... de la API).
class AuthService {
  final ApiClient api;
  AuthService(this.api);

  /// POST /api/auth/login
  /// Body: { "email": "...", "password": "..." }
  Future<RespuestaLogin> login(String email, String password) async {
    try {
      final respuesta = await api.dio.post('/auth/login', data: {
        'email': email.trim(),
        'password': password,
      });
      return RespuestaLogin.fromJson(respuesta.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// GET /api/auth/perfil (necesita el token).
  /// Sirve para revisar si un token guardado todavía funciona.
  Future<Usuario> perfil() async {
    try {
      final respuesta = await api.dio.get('/auth/perfil');
      return Usuario.fromJson(respuesta.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/auth/registro/cliente
  /// Body: { "nombre", "email", "password", "telefono" (opcional) }
  Future<RespuestaLogin> registrarCliente({
    required String nombre,
    required String email,
    required String password,
    String? telefono,
  }) async {
    try {
      final respuesta = await api.dio.post('/auth/registro/cliente', data: {
        'nombre': nombre.trim(),
        'email': email.trim(),
        'password': password,
        // El teléfono solo se manda si el usuario lo escribió.
        if (telefono != null && telefono.trim().isNotEmpty) 'telefono': telefono.trim(),
      });
      return RespuestaLogin.fromJson(respuesta.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// PUT /api/auth/perfil (necesita el token)
  /// Body: nombre, telefono, email y passwordActual (solo si cambias el correo).
  /// Regresa el usuario ya actualizado.
  Future<Usuario> actualizarPerfil({
    required String nombre,
    required String telefono,
    required String email,
    String? passwordActual,
  }) async {
    try {
      final respuesta = await api.dio.put('/auth/perfil', data: {
        'nombre': nombre.trim(),
        'telefono': telefono.trim(),
        'email': email.trim(),
        if (passwordActual != null && passwordActual.isNotEmpty)
          'passwordActual': passwordActual,
      });
      return Usuario.fromJson(respuesta.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// PUT /api/auth/password (necesita el token)
  /// Body: { "actual": "...", "nueva": "..." }
  /// La API regresa un token nuevo y los anteriores dejan de servir,
  /// así que este método regresa ese token para guardarlo.
  Future<String> cambiarPassword({
    required String actual,
    required String nueva,
  }) async {
    try {
      final respuesta = await api.dio.put('/auth/password', data: {
        'actual': actual,
        'nueva': nueva,
      });
      final data = respuesta.data as Map<String, dynamic>;
      final token = data['token'] as String?;
      if (token == null || token.isEmpty) {
        throw ApiException('La API no regresó una sesión nueva.');
      }
      return token;
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/auth/recuperar (sin token)
  /// Body: { "email": "..." }. Responde 200 aunque el correo no exista.
  /// Regresa el mensaje para mostrar al usuario.
  Future<String> recuperar(String email) async {
    try {
      final respuesta = await api.dio.post('/auth/recuperar', data: {
        'email': email.trim(),
      });
      return _mensajeDe(
        respuesta.data,
        'Si el correo está registrado, te enviamos un código.',
      );
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// POST /api/auth/restablecer (sin token)
  /// Body: { "email", "codigo" (6 números), "nueva" }
  /// 400 si el código no es válido o ya venció.
  Future<String> restablecer({
    required String email,
    required String codigo,
    required String nueva,
  }) async {
    try {
      final respuesta = await api.dio.post('/auth/restablecer', data: {
        'email': email.trim(),
        'codigo': codigo.trim(),
        'nueva': nueva,
      });
      return _mensajeDe(
        respuesta.data,
        'Listo, ya puedes entrar con tu nueva contraseña.',
      );
    } catch (e) {
      throw ApiClient.traducirError(e);
    }
  }

  /// Saca el texto "mensaje" de la respuesta, o usa uno por defecto.
  String _mensajeDe(dynamic data, String porDefecto) {
    if (data is Map) {
      final m = data['mensaje'] ?? data['message'];
      if (m != null) return m.toString();
    }
    return porDefecto;
  }
}