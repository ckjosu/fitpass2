import 'package:flutter/material.dart';

/// Colores de las pantallas de entrenamiento, login e historial.
/// Tomados de la paleta oscura del panel web de Gymred.
class TemaEntreno {
  static const fondo = Color(0xFF0B0B0D);
  static const tarjeta = Color(0xFF18191D);
  static const tarjetaClara = Color(0xFF26272D);
  static const naranja = Color(0xFFE53935);
  static const naranjaOscuro = Color(0xFFC62828);
  static const texto = Color(0xFFF5F5F5);
  static const textoSuave = Color(0xFFA1A1AA);
  static const rojo = Color(0xFFEF5350);
  static const verde = Color(0xFF4ADE80);
}

/// Tarjeta oscura con esquinas redondeadas, reutilizable en las pantallas de entrenamiento.
class TarjetaEntreno extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  const TarjetaEntreno({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: padding,
      decoration: BoxDecoration(
        color: TemaEntreno.tarjeta,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: TemaEntreno.tarjetaClara),
      ),
      child: child,
    );
  }
}