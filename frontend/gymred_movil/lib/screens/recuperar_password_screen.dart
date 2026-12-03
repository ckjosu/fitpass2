import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../services/auth_service.dart';
import '../theme/app_theme.dart';

/// Recuperar contraseña en dos pasos:
/// 1) el socio escribe su correo y la API manda un código de 6 números,
/// 2) escribe el código y la contraseña nueva.
class RecuperarPasswordScreen extends StatefulWidget {
  const RecuperarPasswordScreen({super.key});

  @override
  State<RecuperarPasswordScreen> createState() => _RecuperarPasswordScreenState();
}

class _RecuperarPasswordScreenState extends State<RecuperarPasswordScreen> {
  final _formEmail = GlobalKey<FormState>();
  final _formNueva = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _codigo = TextEditingController();
  final _nueva = TextEditingController();
  final _confirmar = TextEditingController();
  bool _paso2 = false;
  bool _guardando = false;
  bool _ocultar = true;

  @override
  void dispose() {
    _email.dispose();
    _codigo.dispose();
    _nueva.dispose();
    _confirmar.dispose();
    super.dispose();
  }

  void _mensaje(String texto) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(texto)));
  }

  /// Pide el código al correo. Lo usa el botón del paso 1 y el de reenviar.
  Future<void> _pedirCodigo() async {
    setState(() => _guardando = true);
    try {
      final texto = await context.read<AuthService>().recuperar(_email.text);
      if (!mounted) return;
      setState(() => _paso2 = true);
      _mensaje(texto);
    } catch (e) {
      if (mounted) _mensaje(e.toString());
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  Future<void> _enviarCodigo() async {
    if (!_formEmail.currentState!.validate()) return;
    await _pedirCodigo();
  }

  Future<void> _restablecer() async {
    if (!_formNueva.currentState!.validate()) return;
    setState(() => _guardando = true);
    try {
      final texto = await context.read<AuthService>().restablecer(
            email: _email.text,
            codigo: _codigo.text,
            nueva: _nueva.text,
          );
      if (!mounted) return;
      _mensaje(texto);
      Navigator.of(context).pop(); // vuelve al login
    } catch (e) {
      if (mounted) _mensaje(e.toString());
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  Widget _boton(String texto, VoidCallback? onPressed) {
    return FilledButton(
      onPressed: _guardando ? null : onPressed,
      child: _guardando
          ? const SizedBox(
              height: 20,
              width: 20,
              child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.blanco),
            )
          : Text(texto),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Recuperar contraseña')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: _paso2 ? _vistaPaso2() : _vistaPaso1(),
      ),
    );
  }

  List<Widget> _vistaPaso1() {
    return [
      const Text(
        'Escribe tu correo y te enviaremos un código de 6 números para cambiar tu contraseña.',
      ),
      const SizedBox(height: 20),
      Form(
        key: _formEmail,
        child: TextFormField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          decoration: const InputDecoration(
            labelText: 'Correo electrónico',
            prefixIcon: Icon(Icons.alternate_email),
          ),
          validator: (v) {
            final t = v?.trim() ?? '';
            if (t.isEmpty) return 'Escribe tu correo';
            if (!t.contains('@') || !t.contains('.')) return 'Escribe un correo válido';
            return null;
          },
        ),
      ),
      const SizedBox(height: 24),
      _boton('Enviar código', _enviarCodigo),
      const SizedBox(height: 8),
      TextButton(
        onPressed: _guardando ? null : () => setState(() => _paso2 = true),
        child: const Text('Ya tengo un código'),
      ),
    ];
  }

  List<Widget> _vistaPaso2() {
    return [
      Text('Escribe el código de 6 números que enviamos a ${_email.text.trim()}.'),
      const SizedBox(height: 20),
      Form(
        key: _formNueva,
        child: Column(
          children: [
            TextFormField(
              controller: _codigo,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(
                labelText: 'Código',
                prefixIcon: Icon(Icons.pin_outlined),
                counterText: '',
              ),
              validator: (v) {
                final t = v?.trim() ?? '';
                if (t.length != 6) return 'El código tiene 6 números';
                return null;
              },
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _nueva,
              obscureText: _ocultar,
              decoration: InputDecoration(
                labelText: 'Contraseña nueva',
                prefixIcon: const Icon(Icons.lock),
                suffixIcon: IconButton(
                  icon: Icon(_ocultar
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined),
                  onPressed: () => setState(() => _ocultar = !_ocultar),
                ),
              ),
              validator: (v) => (v == null || v.length < 6)
                  ? 'Debe tener al menos 6 caracteres'
                  : null,
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _confirmar,
              obscureText: _ocultar,
              decoration: const InputDecoration(
                labelText: 'Confirma la contraseña nueva',
                prefixIcon: Icon(Icons.lock),
              ),
              validator: (v) =>
                  v != _nueva.text ? 'Las contraseñas no coinciden' : null,
            ),
          ],
        ),
      ),
      const SizedBox(height: 24),
      _boton('Cambiar contraseña', _restablecer),
      const SizedBox(height: 8),
      TextButton(
        onPressed: _guardando ? null : _pedirCodigo,
        child: const Text('Reenviar código'),
      ),
    ];
  }
}