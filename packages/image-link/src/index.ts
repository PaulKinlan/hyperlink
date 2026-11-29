const OFFSCREEN_DOCUMENT_PATH = 'offscreen.html';

import {
  pipeline,
  env,
  type ImageSegmentationPipeline,
  type ProgressCallback,
} from '@huggingface/transformers';

if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('dist/wasm/');
  // Force single-threaded execution to avoid dynamic import() in extension service workers.
  env.backends.onnx.wasm.numThreads = 1;
}

env.allowLocalModels = true;

interface ImageLinkMessage {
  action: 'encodeImage' | 'decodeMask';
  name?: string;
  imageData?: string;
  height?: number;
  width?: number;
  maskData?: unknown;
}

class PipelineSingleton {
  static task = 'image-segmentation' as const;
  static model = 'Xenova/detr-resnet-50-panoptic';
  static instance: Promise<ImageSegmentationPipeline> | null = null;

  static async getInstance(
    progress_callback?: ProgressCallback,
  ): Promise<ImageSegmentationPipeline> {
    if (!this.instance) {
      const createPipeline = pipeline as unknown as (
        task: typeof this.task,
        model: string,
        options: {
          progress_callback?: ProgressCallback;
          local_files_only?: boolean;
        },
      ) => Promise<ImageSegmentationPipeline>;
      this.instance = createPipeline(this.task, this.model, {
        progress_callback,
        local_files_only: true,
      });
    }

    return this.instance;
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  handleMessage(request as ImageLinkMessage, sender).then((response) => {
    console.log('Response from offscreen:', request, response);
    // Forward the response back to the content script
    sendResponse(response);
  });
  return true; // Keep the message channel open for async response
});

const handleMessage = async (
  request: ImageLinkMessage,
  _sender: chrome.runtime.MessageSender,
) => {
  if (request.action === 'encodeImage') {
    // Create the offscreen document if it doesn't exist
    if (!(await hasOffscreenDocument())) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
        justification: 'Analyzing images in the background',
      });
    }

    const segmenter = await PipelineSingleton.getInstance(console.log);
    const segmentation = await segmenter(request.imageData ?? '');

    return segmentation;
  } else if (request.action === 'decodeMask') {
    // Create the offscreen document if it doesn't exist
    if (!(await hasOffscreenDocument())) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
        justification: 'Decoding masks in the background',
      });
    }

    const decodingResults = await chrome.runtime.sendMessage({
      target: 'offscreen',
      action: 'decodeMask',
      name: request.name,
      maskData: request.maskData,
    });

    return decodingResults;
  }
};

async function hasOffscreenDocument() {
  // @ts-expect-error - clients is not in the types
  const matchedClients = await clients.matchAll();
  for (const client of matchedClients) {
    if (client.url.endsWith(OFFSCREEN_DOCUMENT_PATH)) {
      return true;
    }
  }
  return false;
}
