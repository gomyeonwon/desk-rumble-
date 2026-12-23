// One worker per image. No image bytes in requests or diagnostics.
self.onmessage = async ({ data: { rgba, gpu } }) => {
  try {
    importScripts(gpu ? "ort.webgpu.min.js" : "ort.wasm.min.js");
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    const start = performance.now();
    const [response, weights] = await Promise.all([
      fetch("u2netp.onnx"),
      fetch("depth.json").then((r) => r.json()),
    ]);
    if (!response.ok) throw Error();
    const session = await ort.InferenceSession.create(
      await response.arrayBuffer(),
      { executionProviders: [gpu ? "webgpu" : "wasm"] },
    );
    try {
      const N = 320 * 320,
        rgb = new Float32Array(N * 3);
      let max = 1;
      for (let i = 0; i < N; i++)
        max = Math.max(max, ...rgba.subarray(4 * i, 4 * i + 3));
      for (let c = 0; c < 3; c++)
        for (let i = 0; i < N; i++)
          rgb[c * N + i] =
            (rgba[4 * i + c] / max - [0.485, 0.456, 0.406][c]) /
            [0.229, 0.224, 0.225][c];
      const ready = performance.now();
      const name = session.outputNames[0];
      const result = await session.run(
        {
          [session.inputNames[0]]: new ort.Tensor(
            "float32",
            rgb,
            [1, 3, 320, 320],
          ),
        },
        [name],
      );
      const mask = Float32Array.from(result[name].data);
      let lo = 1,
        hi = 0;
      for (const v of mask) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (mask.length !== N || !(hi - lo > 0.08)) throw Error();
      let area = 0,
        moment = 0;
      for (let i = 0; i < N; i++) {
        const m = (mask[i] = (mask[i] - lo) / (hi - lo));
        area += m;
        moment += (m * Math.floor(i / 320)) / 319;
      }
      const cy = moment / area,
        radius = Math.sqrt(area / N / Math.PI);
      const [a, b] = weights,
        light = new Float32Array(N),
        depth = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const l = (rgba[4 * i] + rgba[4 * i + 1] + rgba[4 * i + 2]) / 765;
        light[i] = l;
        const features = [Math.floor(i / 320) / 319, mask[i], cy, radius, l, 1];
        let near = 0;
        for (let j = 0; j < b.length; j++) {
          let sum = 0;
          for (let k = 0; k < 6; k++) sum += features[k] * a[k][j];
          near += Math.tanh(sum) * b[j];
        }
        if (!Number.isFinite(near)) throw Error();
        depth[i] = Math.min(1, Math.max(0, near));
      }
      self.postMessage(
        {
          light,
          mask,
          depth,
          backend: gpu ? "WebGPU" : "WASM",
          load: Math.round(ready - start),
          ms: Math.round(performance.now() - ready),
        },
        [light.buffer, mask.buffer, depth.buffer],
      );
    } finally {
      await session.release();
    }
  } catch {
    self.postMessage(null);
  }
};
