import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Colores del panel web (tema oscuro con acento rojo).
class AppColors {
  // Fondos y superficies
  static const fondo = Color(0xFF0B0B0D); // fondo de la página
  static const superficieMenu = Color(0xFF0F0F12);
  static const blanco = Color(0xFF18191D); // tarjetas
  static const superficieHover = Color(0xFF202127);
  static const borde = Color(0xFF26272D);

  // Texto
  static const texto = Color(0xFFF5F5F5);
  static const textoSecundario = Color(0xFFA1A1AA);
  static const textoTenue = Color(0xFF71717A);

  // Marca (rojo Gymred)
  static const naranja = Color(0xFFE53935); // botón principal, acento
  static const naranjaOscuro = Color(0xFFC62828); // hover
  static const naranjaClaro = Color(0x24E53935); // fondo tenue (filtros activos)
  static const textoSobreRojo = Color(0xFF0B0B0D);

  // Estados
  static const verde = Color(0xFF4ADE80); // permitido, disponible
  static const rojo = Color(0xFFEF5350); // denegado, fuera de servicio
  static const ambar = Color(0xFFFBBF24); // en revisión, avisos
  static const azul = Color(0xFF2563EB); // reingreso, en progreso
  static const azulClaro = Color(0x242563EB);

  static Color? get naranjaHover => naranjaOscuro;
}

class AppTheme {
  /// Alias para no romper main.dart, que todavía llama AppTheme.claro.
  static ThemeData get claro => oscuro;

  static ThemeData get oscuro {
    // Archivo para títulos y cifras (estilo marcador); Inter para el texto normal.
    final inter = GoogleFonts.inter().fontFamily;
    final archivo = GoogleFonts.archivo().fontFamily;

    final esquema = const ColorScheme.dark(
      primary: AppColors.naranja,
      onPrimary: AppColors.textoSobreRojo,
      secondary: AppColors.azul,
      onSecondary: AppColors.texto,
      error: AppColors.rojo,
      onError: AppColors.textoSobreRojo,
      surface: AppColors.blanco,
      onSurface: AppColors.texto,
      outline: AppColors.borde,
      surfaceContainerHighest: AppColors.superficieHover,
    );

    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      fontFamily: inter,
      colorScheme: esquema,
      scaffoldBackgroundColor: AppColors.fondo,
      dividerColor: AppColors.borde,
    );

    return base.copyWith(
      textTheme: base.textTheme.copyWith(
        headlineMedium: base.textTheme.headlineMedium?.copyWith(
            fontFamily: archivo, fontWeight: FontWeight.w800, color: AppColors.texto),
        headlineSmall: base.textTheme.headlineSmall?.copyWith(
            fontFamily: archivo, fontWeight: FontWeight.w800, color: AppColors.texto),
        titleLarge: base.textTheme.titleLarge?.copyWith(
            fontFamily: archivo, fontWeight: FontWeight.w700, color: AppColors.texto),
        titleMedium: base.textTheme.titleMedium?.copyWith(color: AppColors.texto),
        bodyMedium: base.textTheme.bodyMedium?.copyWith(color: AppColors.texto),
        bodySmall: base.textTheme.bodySmall?.copyWith(color: AppColors.textoSecundario),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.superficieMenu,
        foregroundColor: AppColors.texto,
        elevation: 0,
        titleTextStyle: TextStyle(
            fontFamily: archivo, fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.texto),
      ),
      cardTheme: CardThemeData(
        color: AppColors.blanco,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: AppColors.borde),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.blanco,
        labelStyle: const TextStyle(color: AppColors.textoSecundario),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.borde),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.borde),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.naranja, width: 2),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.naranja,
          foregroundColor: AppColors.textoSobreRojo,
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: TextStyle(fontFamily: archivo, fontSize: 16, fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.texto,
          side: const BorderSide(color: AppColors.borde),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
      chipTheme: base.chipTheme.copyWith(
        backgroundColor: AppColors.blanco,
        selectedColor: AppColors.naranjaClaro,
        labelStyle: const TextStyle(color: AppColors.texto),
        side: const BorderSide(color: AppColors.borde),
      ),
    );
  }
}