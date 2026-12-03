/// Plan de la plataforma (viene dentro de la suscripción y en GET /api/movil/planes).
class Plan {
  final int id;
  final String nombre;
  final String? descripcion;
  final double precioMensual;
  final int nivel; // el gimnasio exige un nivel mínimo (nivel_requerido)
  final int visitasPorDia;
  final int? visitasPorMes; // null = sin límite de días al mes

  Plan({
    required this.id,
    required this.nombre,
    this.descripcion,
    required this.precioMensual,
    required this.nivel,
    required this.visitasPorDia,
    this.visitasPorMes,
  });

  factory Plan.fromJson(Map<String, dynamic> json) {
    return Plan(
      id: json['id'] as int,
      nombre: json['nombre'] as String,
      descripcion: json['descripcion'] as String?,
      precioMensual: _aDouble(json['precioMensual']),
      nivel: json['nivel'] as int,
      visitasPorDia: json['visitasPorDia'] as int,
      visitasPorMes: json['visitasPorMes'] as int?,
    );
  }
}

/// Suscripción vigente del socio.
class Suscripcion {
  final int id;
  final Plan plan;
  final DateTime fechaInicio;
  final DateTime fechaFin;
  final int visitasHoy;
  final int visitasMes;
  final int visitasRestantesHoy;

  Suscripcion({
    required this.id,
    required this.plan,
    required this.fechaInicio,
    required this.fechaFin,
    required this.visitasHoy,
    required this.visitasMes,
    required this.visitasRestantesHoy,
  });

  factory Suscripcion.fromJson(Map<String, dynamic> json) {
    return Suscripcion(
      id: json['id'] as int,
      plan: Plan.fromJson(json['plan'] as Map<String, dynamic>),
      fechaInicio: _aFecha(json['fechaInicio']),
      fechaFin: _aFecha(json['fechaFin']),
      visitasHoy: json['visitasHoy'] as int,
      visitasMes: json['visitasMes'] as int,
      visitasRestantesHoy: json['visitasRestantesHoy'] as int,
    );
  }

  /// Días que faltan para que venza (0 = vence hoy).
  int get diasRestantes {
    final ahora = DateTime.now();
    final hoy = DateTime(ahora.year, ahora.month, ahora.day);
    return fechaFin.difference(hoy).inDays;
  }

  /// Duración total del periodo (15 días para Esencial, 30 para Plus).
  int get diasTotales {
    final d = fechaFin.difference(fechaInicio).inDays;
    return d <= 0 ? 1 : d;
  }

  /// Qué tanto le queda (1.0 = recién contratada, 0.0 = por vencer).
  double get progreso => (diasRestantes / diasTotales).clamp(0.0, 1.0);

  /// Avisa cuando faltan 3 días o menos para que venza.
  bool get porVencer => diasRestantes <= 3;
}

/// Respuesta completa de GET /api/movil/mi-suscripcion.
class EstadoSuscripcion {
  final bool activa;
  final Suscripcion? suscripcion;
  /// "completa" mientras dure la prueba gratis (10 días, 2 de entrada), o null.
  final String? tipoPrueba;
  final int? diasRestantesPrueba; // días que quedan de los 10
  final int? diasEntradaPruebaRestantes; // días de entrada que quedan (2, 1 o 0)
  final int salidasHoy; // salidas registradas hoy (máximo 2 por día)

  EstadoSuscripcion({
    required this.activa,
    this.suscripcion,
    this.tipoPrueba,
    this.diasRestantesPrueba,
    this.diasEntradaPruebaRestantes,
    this.salidasHoy = 0,
  });

  /// La prueba deja entrar a gimnasios mientras le queden días de entrada.
  bool get pruebaPermiteEntrar =>
      tipoPrueba == 'completa' && (diasEntradaPruebaRestantes ?? 0) > 0;

  factory EstadoSuscripcion.fromJson(Map<String, dynamic> json) {
    final s = json['suscripcion'];
    return EstadoSuscripcion(
      activa: json['activa'] as bool,
      suscripcion: s == null ? null : Suscripcion.fromJson(s as Map<String, dynamic>),
      tipoPrueba: json['tipoPrueba'] as String?,
      diasRestantesPrueba: json['diasRestantesPrueba'] == null
          ? null
          : int.tryParse('${json['diasRestantesPrueba']}'),
      diasEntradaPruebaRestantes: json['diasEntradaPruebaRestantes'] == null
          ? null
          : int.tryParse('${json['diasEntradaPruebaRestantes']}'),
      salidasHoy: int.tryParse('${json['salidasHoy'] ?? 0}') ?? 0,
    );
  }
}

// ---- Ayudantes ----

/// El precio puede llegar como número (699) o como texto ("699.00").
double _aDouble(dynamic valor) {
  if (valor is num) return valor.toDouble();
  return double.tryParse('$valor') ?? 0;
}

/// Las fechas llegan como "2026-10-18". Tomamos solo la fecha, sin hora,
/// para que no se corra un día por la zona horaria.
DateTime _aFecha(dynamic valor) {
  final texto = '$valor';
  return DateTime.parse(texto.length >= 10 ? texto.substring(0, 10) : texto);
}