import { SAM2 } from './sam';
import {
  type ImageSegmentationPipeline,
  env,
  pipeline,
} from '@huggingface/transformers';

let segmenter: ImageSegmentationPipeline | null = null;

if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('wasm/');
}

const samCache: { [key: string]: SAM2 } = {};

interface OffscreenMessage {
  target?: string;
  action: 'encodeImage' | 'decodeMask';
  name: string;
  maskData?: {
    points: { x: number; y: number; label: number }[];
    maskArray?: unknown;
    maskShape?: unknown;
  };
}

const getSAMInstance = async (name: string) => {
  if (samCache[name]) {
    return samCache[name];
  } else {
    const sam = new SAM2();
    await sam.downloadModels();
    await sam.createSessions();
    samCache[name] = sam;
    return sam;
  }
};

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  const message = request as OffscreenMessage;
  if (message.target !== 'offscreen') {
    return false;
  }
  console.log('Received message:', message, sender);
  handleMessage(message, sender).then((response) => {
    console.log('Response from offscreen:', message, response);
    // Forward the response back to the content script
    sendResponse(response);
  });
  return true; // Keep the message channel open for async response
});

const handleMessage = async (
  request: OffscreenMessage,
  _sender: chrome.runtime.MessageSender,
) => {
  if (request.action === 'encodeImage') {
    if (segmenter == null) {
      const createPipeline = pipeline as unknown as (
        task: 'image-segmentation',
        model: string,
      ) => Promise<ImageSegmentationPipeline>;
      segmenter = await createPipeline(
        'image-segmentation',
        'Xenova/detr-resnet-50-panoptic',
      );
    }
    const url =
      'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/cats.jpg';
    const output = await segmenter(url);
    return output;
  }

  if (request.action === 'decodeMask' && request.maskData) {
    const sam = await getSAMInstance(request.name);
    const { points } = request.maskData;

    const startTime = performance.now();

    const decodingResults = await sam.decode(points, null);

    // decodingResults = Tensor [B=1, Masks, W, H]
    console.log(`Decoding took ${performance.now() - startTime} ms`);
    console.log('Decoding results:', decodingResults);

    return decodingResults;
  }
};
