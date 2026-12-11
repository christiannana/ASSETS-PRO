import 'dart:typed_data';

import 'package:crop_your_image/crop_your_image.dart';
import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// Full-screen crop step shown after the camera shot.
class AssetPhotoCropPage extends StatefulWidget {
  const AssetPhotoCropPage({required this.imageBytes, super.key});

  final Uint8List imageBytes;

  @override
  State<AssetPhotoCropPage> createState() => _AssetPhotoCropPageState();
}

class _AssetPhotoCropPageState extends State<AssetPhotoCropPage> {
  final _controller = CropController();
  var _ready = false;
  var _applying = false;
  var _ratio = _CropRatio.free;
  String? _error;

  void _selectRatio(_CropRatio ratio) {
    setState(() {
      _ratio = ratio;
      _error = null;
    });
    _controller.aspectRatio = ratio.value;
  }

  void _validate() {
    if (!_ready || _applying) return;
    setState(() {
      _applying = true;
      _error = null;
    });
    _controller.crop();
  }

  void _onCropped(CropResult result) {
    if (!mounted) return;
    switch (result) {
      case CropSuccess(:final croppedImage):
        Navigator.of(context).pop(croppedImage);
      case CropFailure():
        setState(() {
          _applying = false;
          _error =
              'Le recadrage a échoué. Ajustez le cadre et validez à nouveau.';
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_applying,
      child: Scaffold(
        backgroundColor: AppColors.primary900,
        appBar: AppBar(
          backgroundColor: AppColors.primary800,
          foregroundColor: Colors.white,
          automaticallyImplyLeading: false,
          titleTextStyle: const TextStyle(
            color: Colors.white,
            fontSize: 18,
            fontWeight: FontWeight.w600,
          ),
          title: const Text('Recadrer la photo'),
          leading: TextButton(
            key: const Key('crop-cancel'),
            onPressed: _applying ? null : () => Navigator.of(context).pop(),
            style: TextButton.styleFrom(foregroundColor: Colors.white),
            child: const Text('Annuler'),
          ),
          leadingWidth: 96,
        ),
        body: Column(
          children: [
            Expanded(
              child: Crop(
                image: widget.imageBytes,
                controller: _controller,
                interactive: true,
                baseColor: AppColors.primary900,
                maskColor: const Color(0xB315273C),
                radius: 8,
                filterQuality: FilterQuality.high,
                initialRectBuilder: InitialRectBuilder.withSizeAndRatio(
                  size: 0.86,
                ),
                cornerDotBuilder: (size, alignment) =>
                    const DotControl(color: Colors.white),
                progressIndicator: const Center(
                  child: CircularProgressIndicator(color: Colors.white),
                ),
                onStatusChanged: (status) {
                  if (status == CropStatus.ready && mounted && !_ready) {
                    setState(() => _ready = true);
                  }
                },
                onCropped: _onCropped,
              ),
            ),
            Material(
              color: AppColors.primary800,
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Cadrez le bien. Vous pouvez déplacer le cadre et pincer pour zoomer.',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AppColors.primary100,
                        ),
                      ),
                      const SizedBox(height: 12),
                      SegmentedButton<_CropRatio>(
                        showSelectedIcon: false,
                        style: ButtonStyle(
                          backgroundColor: WidgetStateProperty.resolveWith((
                            states,
                          ) {
                            if (states.contains(WidgetState.selected)) {
                              return AppColors.primary500;
                            }
                            return Colors.transparent;
                          }),
                          foregroundColor: WidgetStateProperty.resolveWith((
                            states,
                          ) {
                            if (states.contains(WidgetState.selected)) {
                              return Colors.white;
                            }
                            return AppColors.primary100;
                          }),
                          side: const WidgetStatePropertyAll(
                            BorderSide(color: AppColors.primary200),
                          ),
                        ),
                        segments: const [
                          ButtonSegment(
                            value: _CropRatio.free,
                            label: Text('Libre'),
                          ),
                          ButtonSegment(
                            value: _CropRatio.fourThree,
                            label: Text('4:3'),
                          ),
                          ButtonSegment(
                            value: _CropRatio.square,
                            label: Text('Carré'),
                          ),
                        ],
                        selected: {_ratio},
                        onSelectionChanged: _applying
                            ? null
                            : (selection) => _selectRatio(selection.first),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 12),
                        Text(
                          _error!,
                          style: const TextStyle(color: Color(0xFFFFB4C0)),
                        ),
                      ],
                      const SizedBox(height: 12),
                      FilledButton(
                        key: const Key('crop-validate'),
                        onPressed: _ready && !_applying ? _validate : null,
                        child: Text(_applying ? 'Préparation…' : 'Valider'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

enum _CropRatio {
  free(null),
  fourThree(4 / 3),
  square(1);

  const _CropRatio(this.value);

  final double? value;
}
