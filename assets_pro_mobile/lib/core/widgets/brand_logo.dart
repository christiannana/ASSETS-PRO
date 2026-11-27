import 'package:flutter/material.dart';

/// Brand lockup. The source file has a black margin around a rounded card;
/// the clip follows that card so the margin never shows.
class BrandLogo extends StatelessWidget {
  const BrandLogo({required this.size, super.key});

  final double size;

  static const asset = 'assets/brand/logo.jpg';

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Logo ASSETS PRO',
      image: true,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.18),
        child: Image.asset(
          asset,
          width: size,
          height: size,
          fit: BoxFit.cover,
          excludeFromSemantics: true,
          filterQuality: FilterQuality.medium,
        ),
      ),
    );
  }
}
