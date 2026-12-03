/// Respuesta de POST /api/movil/acceso y /api/movil/salida
class ResultadoAcceso {
  final bool permitido;
  final String? motivo;
  final String? cliente;
  final String? gimnasio;
  final String? plan;
  final int? visitasRestantesHoy;
  final bool reingreso;
  final int? diasRestantesMes;
  final double? montoCobrado;
  final String? horaSalida;

  ResultadoAcceso({
    required this.permitido,
    this.motivo,
    this.cliente,
    this.gimnasio,
    this.plan,
    this.visitasRestantesHoy,
    this.reingreso = false,
    this.diasRestantesMes,
    this.montoCobrado,
    this.horaSalida,
  });

  factory ResultadoAcceso.fromJson(Map<String, dynamic> json) => ResultadoAcceso(
        permitido: json['permitido'] == true,
        motivo: json['motivo'] as String?,
        cliente: json['cliente'] as String?,
        gimnasio: json['gimnasio'] as String?,
        plan: json['plan'] as String?,
        visitasRestantesHoy: json['visitasRestantesHoy'] == null
            ? null
            : int.tryParse('${json['visitasRestantesHoy']}'),
        reingreso: json['reingreso'] == true,
        diasRestantesMes: json['diasRestantesMes'] == null
            ? null
            : int.tryParse('${json['diasRestantesMes']}'),
        montoCobrado: json['montoCobrado'] == null
            ? null
            : double.tryParse('${json['montoCobrado']}'),
        horaSalida: json['horaSalida'] as String?,
      );
}