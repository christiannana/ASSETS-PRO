import 'package:flutter/material.dart';

/// The steel-and-gold mark. The file is cropped tight and the page color
/// shows through the counters of the letter.
class BrandLogo extends StatelessWidget {
  const BrandLogo({required this.size, super.key});

  final double size;

  static const asset = 'assets/brand/logo.png';

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Logo ASSETS PRO',
      image: true,
      child: Image.asset(
        asset,
        width: size,
        height: size,
        fit: BoxFit.contain,
        excludeFromSemantics: true,
        filterQuality: FilterQuality.medium,
      ),
    );
  }
}
