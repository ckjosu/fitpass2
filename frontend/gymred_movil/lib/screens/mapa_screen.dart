import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/gimnasio.dart';
import '../services/movil_service.dart';
import '../services/ubicacion_service.dart';
import '../theme/app_theme.dart';
import 'detalle_gimnasio_screen.dart';

/// Cuántos gimnasios cercanos mostrar en el mapa y en la lista.
const _maximoCercanos = 5;

class _Datos {
  final List<GimnasioResumen> gimnasios;
  final LatLng? miPosicion;
  const _Datos(this.gimnasios, this.miPosicion);
}

/// Mapa con tu ubicación y los gimnasios más cercanos numerados.
/// Abajo está la lista con nombre y distancia; al tocar un número o una fila
/// aparece la tarjeta con dirección, ficha y cómo llegar.
class MapaScreen extends StatefulWidget {
  const MapaScreen({super.key});

  @override
  State<MapaScreen> createState() => _MapaScreenState();
}

class _MapaScreenState extends State<MapaScreen> {
  final _mapa = MapController();
  late Future<_Datos> _futuro;
  GimnasioResumen? _seleccionado;

  @override
  void initState() {
    super.initState();
    _futuro = _cargar();
  }

  @override
  void dispose() {
    _mapa.dispose();
    super.dispose();
  }

  Future<_Datos> _cargar() async {
    final movil = context.read<MovilService>();
    final pos = await UbicacionService().posicionActual();
    // Con lat y lng la API regresa distanciaKm y ordena por cercanía.
    final lista = await movil.gimnasios(lat: pos?.latitude, lng: pos?.longitude);
    final miPos = pos == null ? null : LatLng(pos.latitude, pos.longitude);
    return _Datos(lista, miPos);
  }

  void _recargar() {
    setState(() {
      _futuro = _cargar();
    });
  }

  void _abrirFicha(GimnasioResumen g) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => DetalleGimnasioScreen(gimnasio: g),
      ),
    );
  }

  Future<void> _comoLlegar(GimnasioResumen g) async {
    final url = Uri.parse(
      'https://www.google.com/maps/dir/?api=1&destination=${g.latitud},${g.longitud}',
    );
    final abrio = await launchUrl(url, mode: LaunchMode.externalApplication);
    if (!abrio && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No se pudo abrir el mapa del teléfono.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mapa de gimnasios')),
      body: FutureBuilder<_Datos>(
        future: _futuro,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(
              child: CircularProgressIndicator(color: AppColors.naranja),
            );
          }
          if (snap.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(snap.error.toString(), textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: _recargar,
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            );
          }

          final datos = snap.data!;
          final miPos = datos.miPosicion;

          // Solo los gimnasios con coordenadas, los más cercanos primero.
          final conUbicacion = datos.gimnasios
              .where((g) => g.latitud != null && g.longitud != null)
              .toList();
          final cercanos = conUbicacion.take(_maximoCercanos).toList();
          final puntos = cercanos.map((g) => LatLng(g.latitud!, g.longitud!)).toList();

          // Centro inicial: tu posición; si no hay, el primer gimnasio.
          final inicio = miPos ?? (puntos.isNotEmpty ? puntos.first : const LatLng(0, 0));
          // Lo que debe verse en pantalla: tú y los gimnasios cercanos.
          final encuadre = [?miPos, ...puntos];

          final sel = _seleccionado;
          final Widget panel;
          if (sel != null) {
            panel = _TarjetaMapa(
              gimnasio: sel,
              onFicha: () => _abrirFicha(sel),
              onLlegar: () => _comoLlegar(sel),
              onCerrar: () {
                setState(() {
                  _seleccionado = null;
                });
              },
            );
          } else {
            panel = _ListaCercanos(
              gimnasios: cercanos,
              conDistancia: miPos != null,
              onTap: (g) {
                setState(() {
                  _seleccionado = g;
                });
              },
            );
          }

          return Column(
            children: [
              Expanded(
                child: FlutterMap(
                  mapController: _mapa,
                  options: MapOptions(
                    initialCenter: inicio,
                    initialZoom: 13,
                    onMapReady: () {
                      if (encuadre.length > 1) {
                        _mapa.fitCamera(
                          CameraFit.bounds(
                            bounds: LatLngBounds.fromPoints(encuadre),
                            padding: const EdgeInsets.all(60),
                          ),
                        );
                      }
                    },
                    // Tocar el mapa vacío cierra la tarjeta.
                    onTap: (_, _) {
                      setState(() {
                        _seleccionado = null;
                      });
                    },
                  ),
                  children: [
                    TileLayer(
                      urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'com.example.gymred_movil',
                    ),
                    MarkerLayer(
                      markers: [
                        if (miPos != null)
                          Marker(
                            point: miPos,
                            width: 28,
                            height: 28,
                            child: Container(
                              decoration: BoxDecoration(
                                color: AppColors.azul,
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 3),
                              ),
                            ),
                          ),
                      ],
                    ),
                    MarkerLayer(
                      markers: [
                        for (var i = 0; i < cercanos.length; i++)
                          Marker(
                            point: puntos[i],
                            width: 36,
                            height: 36,
                            child: GestureDetector(
                              onTap: () {
                                setState(() {
                                  _seleccionado = cercanos[i];
                                });
                              },
                              child: _PinNumero(
                                numero: i + 1,
                                seleccionado: _seleccionado?.id == cercanos[i].id,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
              Container(
                width: double.infinity,
                color: Theme.of(context).scaffoldBackgroundColor,
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                child: panel,
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Pin circular con el número del gimnasio en la lista.
class _PinNumero extends StatelessWidget {
  final int numero;
  final bool seleccionado;
  const _PinNumero({required this.numero, required this.seleccionado});

  @override
  Widget build(BuildContext context) {
    return Container(
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: seleccionado ? AppColors.azul : AppColors.naranja,
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: const [
          BoxShadow(color: Color(0x44000000), blurRadius: 4, offset: Offset(0, 2)),
        ],
      ),
      child: Text(
        '$numero',
        style: const TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.w800,
          fontSize: 14,
        ),
      ),
    );
  }
}

/// Lista de los gimnasios cercanos con su número, nombre y distancia.
class _ListaCercanos extends StatelessWidget {
  final List<GimnasioResumen> gimnasios;
  final bool conDistancia;
  final ValueChanged<GimnasioResumen> onTap;

  const _ListaCercanos({
    required this.gimnasios,
    required this.conDistancia,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;

    if (gimnasios.isEmpty) {
      return const Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: EdgeInsets.all(14),
          child: Text(
            'Ningún gimnasio tiene ubicación todavía.',
            textAlign: TextAlign.center,
          ),
        ),
      );
    }

    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Text(
              conDistancia
                  ? 'Gimnasios más cercanos'
                  : 'Activa la ubicación para ver las distancias',
              style: textos.titleSmall?.copyWith(fontWeight: FontWeight.w700),
            ),
          ),
          ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 200),
            child: ListView.separated(
              shrinkWrap: true,
              padding: const EdgeInsets.only(bottom: 8),
              itemCount: gimnasios.length,
              separatorBuilder: (_, _) => const Divider(height: 1),
              itemBuilder: (context, i) {
                final g = gimnasios[i];
                return ListTile(
                  dense: true,
                  onTap: () => onTap(g),
                  leading: CircleAvatar(
                    radius: 14,
                    backgroundColor: AppColors.naranja,
                    child: Text(
                      '${i + 1}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  title: Text(
                    g.nombre,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  trailing: g.distanciaKm == null
                      ? null
                      : Text(
                          '${g.distanciaKm!.toStringAsFixed(1)} km',
                          style: const TextStyle(
                            color: AppColors.naranja,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _TarjetaMapa extends StatelessWidget {
  final GimnasioResumen gimnasio;
  final VoidCallback onFicha;
  final VoidCallback onLlegar;
  final VoidCallback onCerrar;

  const _TarjetaMapa({
    required this.gimnasio,
    required this.onFicha,
    required this.onLlegar,
    required this.onCerrar,
  });

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    final direccion = gimnasio.direccion.isEmpty
        ? 'Sin dirección todavía'
        : gimnasio.direccion;

    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    gimnasio.nombre,
                    style: textos.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: onCerrar,
                ),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(Icons.location_on_outlined,
                    size: 18, color: AppColors.naranja),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    direccion,
                    style: textos.bodySmall?.copyWith(color: AppColors.textoSecundario),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: onFicha,
                    icon: const Icon(Icons.info_outline),
                    label: const Text('Ver ficha'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: onLlegar,
                    icon: const Icon(Icons.directions),
                    label: const Text('Cómo llegar'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}