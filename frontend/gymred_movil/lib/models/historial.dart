class ItemHistorial {
  final DateTime fecha;
  final bool permitido;
  final String? motivo;
  final String gimnasio;
  final DateTime? horaSalida;

  const ItemHistorial({
    required this.fecha,
    required this.permitido,
    this.motivo,
    required this.gimnasio,
    this.horaSalida,
  });

  factory ItemHistorial.fromJson(Map<String, dynamic> json) {
    final fechaTexto = '${json['registrado_en'] ?? ''}';
    final salidaTexto = json['horaSalida'];
    final salida = salidaTexto == null ? null : DateTime.tryParse('$salidaTexto');
    return ItemHistorial(
      fecha: (DateTime.tryParse(fechaTexto) ?? DateTime.now()).toLocal(),
      permitido: json['resultado'] == 'permitido',
      motivo: json['motivo'] as String?,
      gimnasio: '${json['gimnasio'] ?? 'Gimnasio'}',
      horaSalida: salida?.toLocal(),
    );
  }
}