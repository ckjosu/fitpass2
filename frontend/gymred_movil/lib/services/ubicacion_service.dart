import 'package:geolocator/geolocator.dart';

/// Pide permiso de ubicación y regresa la posición actual.
/// Primero intenta la posición en vivo; si el GPS no responde, usa la última guardada.
/// Regresa null si el GPS está apagado o no hay permiso.
class UbicacionService {
  Future<Position?> posicionActual() async {
    try {
      final activo = await Geolocator.isLocationServiceEnabled()
          .timeout(const Duration(seconds: 15));
      if (!activo) return null;

      var permiso = await Geolocator.checkPermission()
          .timeout(const Duration(seconds: 15));
      if (permiso == LocationPermission.denied) {
        permiso = await Geolocator.requestPermission();
      }
      if (permiso == LocationPermission.denied ||
          permiso == LocationPermission.deniedForever) {
        return null;
      }

      try {
        // Posición en vivo: dónde estás ahora.
        return await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
        ).timeout(const Duration(seconds: 15));
      } catch (_) {
        // Si el GPS no responde a tiempo, la última posición guardada.
        return await Geolocator.getLastKnownPosition();
      }
    } catch (_) {
      return null;
    }
  }
}