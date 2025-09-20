

import JSZip from 'jszip';
import { type FilterState, type ProcessedRun } from './types';

// --- Worker Payload Interface ---
interface WorkerPayload {
  runs: {
    id: string;
    displayName: string;
    tags: string[];
    hyperparameters: ProcessedRun['hyperparameters'];
    stateText: string;
    configText?: string;
    bestEvalLoss: number | null;
    bestEvalLossStep: number | null;
  }[];
  reportHtml: string;
  filterState: FilterState;
  thumbnails: Record<string, string>; // name -> base64 data URL string
  viewerFiles: Record<string, string>; // path -> content
}

// --- Utility Functions ---
async function sha256(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// --- Static File Contents ---
const LICENSE_TEXT = `MIT License

Copyright (c) 2024

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const NOTICE_TEXT = `This software incorporates the following third-party libraries:

- React (https://react.dev/) - MIT License
- Recharts (https://recharts.org/) - MIT License
- Tailwind CSS (https://tailwindcss.com/) - MIT License
- JSZip (https://stuk.github.io/jszip/) - MIT or GPLv3 License
- Ajv (https://ajv.js.org/) - MIT License
- html-to-image (https://github.com/bubkoo/html-to-image) - MIT License`;


self.onmessage = async (e: MessageEvent<WorkerPayload>) => {
  const { runs, reportHtml, filterState, thumbnails, viewerFiles } = e.data;
  
  try {
    const zip = new JSZip();
    const manifest: any = {
      version: "1.0",
      app: { name: "AutoTrain Companion", appVersion: "1.2.0" },
      schema: { filterState: filterState.version },
      generatedAt: new Date().toISOString(),
      environment: {
        browser: self.navigator.userAgent,
        platform: self.navigator.platform,
      },
      runs: [],
      hashes: {},
    };

    const addFile = async (path: string, content: string | Blob) => {
        const blob = content instanceof Blob ? content : new Blob([content]);
        manifest.hashes[path] = await sha256(blob);
        zip.file(path, blob);
    };

    // 1. Add static and report files
    await addFile("report.html", reportHtml);
    await addFile("filter-preset.json", JSON.stringify(filterState, null, 2));
    await addFile("LICENSE", LICENSE_TEXT);
    await addFile("NOTICE.txt", NOTICE_TEXT);

    // 2. Add viewer application files (including ARTIFACT.md)
    for (const [path, content] of Object.entries(viewerFiles)) {
        await addFile(path, content);
    }

    // 3. Add thumbnails
    const thumbnailsFolder = zip.folder("thumbnails");
    for (const [name, dataUrl] of Object.entries(thumbnails)) {
        const base64Data = dataUrl.split(',')[1];
        if (base64Data) {
            const path = `thumbnails/${name}.png`;
            const blob = new Blob([Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))], { type: 'image/png' });
            manifest.hashes[path] = await sha256(blob);
            thumbnailsFolder?.file(`${name}.png`, base64Data, { base64: true });
        }
    }

    // 4. Add run files and build README
    let readmeContent = `AutoTrain Companion – Captain’s Logbook\nGenerated: ${manifest.generatedAt}\n\n`;
    readmeContent += "Runs included:\n";
    const runsFolder = zip.folder("runs");

    for (const run of runs) {
        const runFolder = runsFolder?.folder(run.id);
        const hasConfig = !!run.configText;
        
        // Add run files
        await addFile(`runs/${run.id}/trainer_state.json`, run.stateText);
        if (hasConfig) {
            await addFile(`runs/${run.id}/config.json`, run.configText!);
        }
        
        // Update manifest
        manifest.runs.push({
            id: run.id,
            name: run.displayName,
            hasConfig,
            path: `runs/${run.id}/`,
        });

        // Update README
        const bestEval = run.bestEvalLoss !== null 
            ? `• best eval loss ${run.bestEvalLoss.toFixed(4)} @ step ${run.bestEvalLossStep}`
            : '';
        const node = run.hyperparameters.node ? `• node: ${run.hyperparameters.node}` : '';
        const gpu = run.hyperparameters.gpu ? `• gpu: ${run.hyperparameters.gpu}` : '';
        readmeContent += `- ${run.displayName} (${run.id}) ${bestEval} ${node} ${gpu}\n`;
    }

    readmeContent += `\nOpen report.html for a static summary.\n`;
    readmeContent += `Open viewer-lite.html for an interactive analysis of the included runs.\n`;
    readmeContent += `Reload this preset in your main app via the Import Preset button.\n`;
    readmeContent += `See ARTIFACT.md for details on the file format specification.\n`;
    readmeContent += `Best checkpoints are under /runs/<id>/ .`;
    
    await addFile("README.txt", readmeContent);

    // 5. Add the final manifest
    await addFile("manifest.json", JSON.stringify(manifest, null, 2));
    
    // 6. Generate and send back the zip blob
    const blob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 9 }
    });
    
    const zipName = `autotrain-artifact-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.zip`;
    self.postMessage({ blob, name: zipName });

  } catch (error) {
    console.error('Error in zip worker:', error);
    self.postMessage({ error: error instanceof Error ? error.message : 'An unknown error occurred' });
  }
};