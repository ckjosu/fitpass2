import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../services/movil_service.dart';
import '../theme/app_theme.dart';

/// Muestra en qué gimnasio está el socio y un contador desde que entró.
/// Si el socio no está dentro, o la API aún no responde, no muestra nada.
class VisitaActivaCard extends StatefulWidget {
  const VisitaActivaCard({super.key});

  @override
  State<VisitaActivaCard> createState() => _VisitaActivaCardState();
}

class _VisitaActivaCardState extends State<VisitaActivaCard> {
  late Future<_Visita?> _futuro;
  Timer? _reloj;
  Duration _transcurrido = Duration.zero;

  @override
  void initState() {
    super.initState();
    _futuro = _cargar();
  }

  @override
  void dispose() {
    _reloj?.cancel();
    super.dispose();
  }

  Future<_Visita?> _cargar() async {
    try {
      final movil = context.read<MovilService>();
      final r = await movil.api.dio.get('/movil/visita-activa');
      final data = r.data as Map<String, dynamic>;
      if (data['activa'] != true) return null;

      final visita = _Visita(
        gimnasio: data['gimnasio'] as String? ?? 'Gimnasio',
        entrada: DateTime.parse(data['horaEntrada'] as String).toLocal(),
      );
      _iniciarReloj(visita);
      return visita;
    } catch (_) {
      return null;
    }
  }

  void _iniciarReloj(_Visita visita) {
    _reloj?.cancel();
    _tick(visita);
    _reloj = Timer.periodic(const Duration(seconds: 1), (_) => _tick(visita));
  }

  void _tick(_Visita visita) {
    if (!mounted) return;
    setState(() {
      _transcurrido = DateTime.now().difference(visita.entrada);
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_Visita?>(
      future: _futuro,
      builder: (context, snap) {
        final visita = snap.data;
        if (visita == null) return const SizedBox.shrink();

        return Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.blanco,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.verde),
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.verde.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.fitness_center, color: AppColors.verde),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Estás en ${visita.gimnasio}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Tiempo dentro: ${_formato(_transcurrido)}',
                      style: const TextStyle(color: AppColors.textoSecundario),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _Visita {
  final String gimnasio;
  final DateTime entrada;
  _Visita({required this.gimnasio, required this.entrada});
}

String _formato(Duration d) {
  String dos(int n) => n.toString().padLeft(2, '0');
  return '${dos(d.inHours)}:${dos(d.inMinutes % 60)}:${dos(d.inSeconds % 60)}';
}