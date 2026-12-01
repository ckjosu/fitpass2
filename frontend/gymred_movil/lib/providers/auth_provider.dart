import 'package:flutter/foundation.dart';
import '../models/usuario.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/token_storage.dart';

/// Los tres estados posibles de la sesión.
enum EstadoSesion { revisando, sinSesion, conSesion }

/// Controla la sesión del socio. Las pantallas lo "escuchan"
/// y se redibujan solas cuando algo cambia (notifyListeners).
class AuthProvider extends ChangeNotifier {
  final AuthService _auth;
  final TokenStorage _storage;

  EstadoSesion estado = EstadoSesion.revisando;
  Usuario? usuario;
  bool cargando = false;
  String? error;

  AuthProvider(this._auth, this._storage, ApiClient api) {
    // Si la API responde 401 en cualquier pantalla, regresamos al login.
    api.alExpirarSesion = cerrarSesion;
  }

  /// Al abrir la app: si hay un token guardado, revisa que siga sirviendo.
  Future<void> revisarSesion() async {
    final token = await _storage.leer();
    if (token == null) {
      estado = EstadoSesion.sinSesion;
      notifyListeners();
      return;
    }
    try {
      final u = await _auth.perfil();
      if (u.esCliente) {
        usuario = u;
        estado = EstadoSesion.conSesion;
      } else {
        await _storage.borrar();
        estado = EstadoSesion.sinSesion;
      }
    } on ApiException catch (e) {
      if (e.status == 401) await _storage.borrar(); // token vencido
      estado = EstadoSesion.sinSesion;
    }
    notifyListeners();
  }

  /// Inicia sesión. Regresa true si salió bien.
  Future<bool> login(String email, String password) async {
    cargando = true;
    error = null;
    notifyListeners();
    try {
      final r = await _auth.login(email, password);
      // La API también deja entrar a dueños; esta app es solo para socios.
      if (!r.usuario.esCliente) {
        error = 'Esta app es para socios. Los dueños usan el panel web.';
        return false;
      }
      await _storage.guardar(r.token);
      usuario = r.usuario;
      estado = EstadoSesion.conSesion;
      return true;
    } on ApiException catch (e) {
      error = e.mensaje;
      return false;
    } finally {
      cargando = false;
      notifyListeners();
    }
  }

  /// Borra el mensaje de error (al cambiar de pantalla, por ejemplo).
  void limpiarError() {
    if (error != null) {
      error = null;
      notifyListeners();
    }
  }

  /// Registra un socio nuevo y deja la sesión iniciada.
  Future<bool> registrar({
    required String nombre,
    required String email,
    required String password,
    String? telefono,
  }) async {
    cargando = true;
    error = null;
    notifyListeners();
    try {
      final r = await _auth.registrarCliente(
        nombre: nombre,
        email: email,
        password: password,
        telefono: telefono,
      );
      await _storage.guardar(r.token);
      usuario = r.usuario;
      estado = EstadoSesion.conSesion;
      return true;
    } on ApiException catch (e) {
      error = e.mensaje;
      return false;
    } finally {
      cargando = false;
      notifyListeners();
    }
  }

  /// Cambia la contraseña y guarda el token nuevo que regresa la API.
  /// Sin este paso, el token anterior deja de servir y el socio sale al login.
  Future<void> cambiarPassword({
    required String actual,
    required String nueva,
  }) async {
    final nuevoToken = await _auth.cambiarPassword(actual: actual, nueva: nueva);
    await _storage.guardar(nuevoToken);
  }

  /// Guarda los datos y actualiza el usuario en memoria,
  /// así el encabezado de Perfil se redibuja solo.
  Future<void> actualizarPerfil({
    required String nombre,
    required String telefono,
    required String email,
    String? passwordActual,
  }) async {
    usuario = await _auth.actualizarPerfil(
      nombre: nombre,
      telefono: telefono,
      email: email,
      passwordActual: passwordActual,
    );
    notifyListeners();
  }

  Future<void> cerrarSesion() async {
    await _storage.borrar();
    usuario = null;
    estado = EstadoSesion.sinSesion;
    notifyListeners();
  }
}