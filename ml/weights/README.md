# ml/weights

Model weights (`*.pt`, `*.onnx`) are **not committed**.

At runtime the detector loads weights from `DETECTOR_WEIGHTS` (default `/data/weights/detector.pt` inside the `app_data` Docker volume). Where trained weights are published will be documented in Stage 3.
