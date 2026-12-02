import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:provider/provider.dart';

import '../models/acceso.dart';
import '../services/movil_service.dart';
import '../theme/app_theme.dart';

/// Escanea el QR del gimnasio para registrar entrada o salida.
class EscanearQrScreen extends StatefulWidget {
  const EscanearQrScreen({super.key});

  @override
  State<EscanearQrScreen> createState() => _EscanearQrScreenState();
}

class _EscanearQrScreenState extends State<EscanearQrScreen> {
  final _camara = MobileScannerController();
  bool _procesando = false;
  bool _esSalida = false;
  ResultadoAcceso? _resultado;

  @override
  void dispose() {
    _camara.dispose();
    super.dispose();
  }

  Future<void> _alDetectar(BarcodeCapture captura) async {
    // Ignora lecturas mientras se procesa una o mientras se muestra el resultado.
    if (_procesando || _resultado != null) return;

    final codigo =
        captura.barcodes.isEmpty ? null : captura.barcodes.first.rawValue;
    if (codigo == null || codigo.trim().isEmpty) return;

    setState(() {
      _procesando = true;
    });

    try {
      final servicio = context.read<MovilService>();
      final resultado = _esSalida
          ? await servicio.salir(codigo)
          : await servicio.entrar(codigo);
      if (!mounted) return;
      setState(() {
        _resultado = resultado;
      });
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString())),
      );
      setState(() {
        _procesando = false;
      });
    }
  }

  void _escanearOtra() {
    setState(() {
      _resultado = null;
      _procesando = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final resultado = _resultado;

    final String titulo = resultado == null
        ? (_esSalida ? 'Registrar salida' : 'Escanear QR')
        : (resultado.permitido
            ? (_esSalida ? 'Salida registrada' : 'Acceso autorizado')
            : (_esSalida ? 'Salida no registrada' : 'Acceso rechazado'));

    return Scaffold(
      appBar: AppBar(title: Text(titulo)),
      body: resultado != null
          ? _Resultado(
              resultado: resultado,
              esSalida: _esSalida,
              onOtra: _escanearOtra,
              onListo: () => Navigator.of(context).pop(),
            )
          : Stack(
              children: [
                MobileScanner(
                  controller: _camara,
                  onDetect: _alDetectar,
                ),
                Positioned(
                  top: 16,
                  left: 16,
                  right: 16,
                  child: SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(
                        value: false,
                        label: Text('Entrada'),
                        icon: Icon(Icons.login),
                      ),
                      ButtonSegment(
                        value: true,
                        label: Text('Salida'),
                        icon: Icon(Icons.logout),
                      ),
                    ],
                    selected: {_esSalida},
                    onSelectionChanged: (s) =>
                        setState(() => _esSalida = s.first),
                  ),
                ),
                Positioned(
                  left: 16,
                  right: 16,
                  bottom: 48,
                  child: Text(
                    _esSalida
                        ? 'Apunta la cámara al QR para registrar tu salida'
                        : 'Apunta la cámara al QR de la entrada',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                      backgroundColor: Colors.black54,
                    ),
                  ),
                ),
                if (_procesando)
                  const Center(
                    child: CircularProgressIndicator(color: AppColors.naranja),
                  ),
              ],
            ),
    );
  }
}

class _Resultado extends StatelessWidget {
  final ResultadoAcceso resultado;
  final bool esSalida;
  final VoidCallback onOtra;
  final VoidCallback onListo;

  const _Resultado({
    required this.resultado,
    required this.esSalida,
    required this.onOtra,
    required this.onListo,
  });

  String _fechaHora() {
    final ahora = DateTime.now();
    String dos(int n) => n.toString().padLeft(2, '0');
    return '${dos(ahora.day)}/${dos(ahora.month)}/${ahora.year} · '
        '${dos(ahora.hour)}:${dos(ahora.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    final ok = resultado.permitido;
    final color = ok ? AppColors.verde : AppColors.rojo;

    final String etiquetaEstado = ok
        ? (esSalida ? 'SALIDA REGISTRADA' : 'PASO CONCEDIDO')
        : (esSalida ? 'SALIDA NO REGISTRADA' : 'PASO NO CONCEDIDO');

    final String titulo = ok
        ? (esSalida
            ? 'Hasta pronto'
            : (resultado.reingreso ? 'Bienvenido de nuevo' : '¡Acceso autorizado!'))
        : (esSalida ? 'No se pudo registrar' : 'Acceso denegado');

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          const SizedBox(height: 16),
          Container(
            width: 120,
            height: 120,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: color.withValues(alpha: 0.12),
              boxShadow: [
                BoxShadow(
                  color: color.withValues(alpha: 0.35),
                  blurRadius: 40,
                  spreadRadius: 4,
                ),
              ],
            ),
            child: Icon(
              ok ? Icons.check_rounded : Icons.close_rounded,
              size: 64,
              color: color,
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              etiquetaEstado,
              style: TextStyle(
                color: color,
                fontSize: 12,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.2,
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            titulo,
            textAlign: TextAlign.center,
            style: textos.headlineSmall?.copyWith(fontSize: 26),
          ),
          const SizedBox(height: 8),
          if (resultado.motivo != null)
            Text(
              resultado.motivo!,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.textoSecundario),
            ),
          const SizedBox(height: 24),
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: AppColors.blanco,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: AppColors.borde),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: Column(
                children: [
                  Container(
                    height: 4,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: ok
                            ? [AppColors.verde, AppColors.naranja]
                            : [AppColors.rojo, AppColors.naranjaOscuro],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        if (resultado.gimnasio != null)
                          _Dato(
                            icono: Icons.fitness_center,
                            titulo: 'Gimnasio',
                            valor: resultado.gimnasio!,
                            etiqueta: ok ? 'ACTIVO' : null,
                          ),
                        if (resultado.plan != null)
                          _Dato(
                            icono: Icons.card_membership,
                            titulo: 'Plan',
                            valor: resultado.plan!,
                          ),
                        if (ok && resultado.diasRestantesMes != null)
                          _Dato(
                            icono: Icons.calendar_today,
                            titulo: 'Días que te quedan este mes',
                            valor: '${resultado.diasRestantesMes}',
                          ),
                        if (ok && !esSalida && resultado.montoCobrado != null)
                          _Dato(
                            icono: Icons.payments,
                            titulo: resultado.reingreso
                                ? 'Cobro por reingreso (50%)'
                                : 'Cobro de la visita',
                            valor:
                                '\$${resultado.montoCobrado!.toStringAsFixed(2)}',
                          ),
                        if (ok && esSalida && resultado.horaSalida != null)
                          _Dato(
                            icono: Icons.logout,
                            titulo: 'Hora de salida',
                            valor: formatearHora(resultado.horaSalida!),
                          ),
                        _Dato(
                          icono: Icons.schedule,
                          titulo: 'Fecha y hora',
                          valor: _fechaHora(),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          FilledButton(onPressed: onListo, child: const Text('Listo')),
          const SizedBox(height: 10),
          OutlinedButton(
            onPressed: onOtra,
            child: const Text('Escanear otra vez'),
          ),
        ],
      ),
    );
  }
}

class _Dato extends StatelessWidget {
  final IconData icono;
  final String titulo;
  final String valor;
  final String? etiqueta;

  const _Dato({
    required this.icono,
    required this.titulo,
    required this.valor,
    this.etiqueta,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.naranjaClaro,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icono, size: 18, color: AppColors.naranja),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(titulo,
                    style: const TextStyle(
                        fontSize: 12, color: AppColors.textoSecundario)),
                const SizedBox(height: 2),
                Text(valor,
                    style: const TextStyle(
                        fontWeight: FontWeight.w700, color: AppColors.texto)),
              ],
            ),
          ),
          if (etiqueta != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.verde.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                etiqueta!,
                style: const TextStyle(
                    color: AppColors.verde,
                    fontSize: 11,
                    fontWeight: FontWeight.w800),
              ),
            ),
        ],
      ),
    );
  }
}

/// Convierte la hora de salida a "HH:mm".
/// Acepta "HH:mm:ss" o una fecha completa (ISO) en UTC.
String formatearHora(String hora) {
  String dos(int n) => n.toString().padLeft(2, '0');

  final fecha = DateTime.tryParse(hora);
  if (fecha != null) {
    final local = fecha.toLocal();
    return '${dos(local.hour)}:${dos(local.minute)}';
  }

  final partes = hora.split(':');
  if (partes.length >= 2) {
    return '${partes[0].padLeft(2, '0')}:${partes[1].padLeft(2, '0')}';
  }
  return hora;
}