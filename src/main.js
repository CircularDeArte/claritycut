import './style.css';
import { removeBackground } from '@imgly/background-removal';

// Application State
const state = {
  originalFile: null,
  originalImage: null,
  originalUrl: null,
  bgRemovedImage: null, // Cached canvas/image with background removed
  isBgRemovedLoading: false,
  
  // Parameters
  removeBg: false,
  scale: 1,
  targetWidth: 0,
  targetHeight: 0,
  maintainAspectRatio: true,
  
  // Enhancement parameters
  sharpen: 0,
  denoise: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  
  // UI Slider comparison
  sliderPosition: 50 // percentage
};

// UI Elements
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const workspaceActive = document.getElementById('workspace-active');
const imgOriginal = document.getElementById('image-original');
const canvasProcessed = document.getElementById('canvas-processed');
const splitContainer = document.getElementById('split-container');
const originalSide = document.getElementById('original-side');
const splitHandle = document.getElementById('split-handle');
const dimensionsBadge = document.getElementById('dimensions-badge');

// Controls
const toggleRemoveBg = document.getElementById('toggle-remove-bg');
const scaleButtons = document.querySelectorAll('.btn-scale');
const inputWidth = document.getElementById('input-width');
const inputHeight = document.getElementById('input-height');
const toggleAspectRatio = document.getElementById('toggle-aspect-ratio');

// Sliders & Values
const sliders = {
  sharpen: { input: document.getElementById('slider-sharpen'), val: document.getElementById('val-sharpen'), unit: '%' },
  denoise: { input: document.getElementById('slider-denoise'), val: document.getElementById('val-denoise'), unit: '%' },
  brightness: { input: document.getElementById('slider-brightness'), val: document.getElementById('val-brightness'), unit: '%' },
  contrast: { input: document.getElementById('slider-contrast'), val: document.getElementById('val-contrast'), unit: '%' },
  saturation: { input: document.getElementById('slider-saturation'), val: document.getElementById('val-saturation'), unit: '%' },
  quality: { input: document.getElementById('slider-quality'), val: document.getElementById('val-quality'), unit: '%' }
};

// Overlays & Buttons
const loaderOverlay = document.getElementById('loader-overlay');
const loaderTitle = document.getElementById('loader-title');
const loaderDesc = document.getElementById('loader-desc');
const loaderProgress = document.getElementById('loader-progress');
const btnChangeImage = document.getElementById('btn-change-image');
const btnResetFilters = document.getElementById('btn-reset-filters');
const btnDownload = document.getElementById('btn-download');
const jpgQualityContainer = document.getElementById('jpg-quality-container');
const exportFormatRadios = document.getElementsByName('export-format');

// -------------------------------------------------------------
// EVENT LISTENERS & INITIALIZATION
// -------------------------------------------------------------

// Dropzone interaction
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('hover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('hover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('hover');
  if (e.dataTransfer.files.length > 0) {
    handleFile(e.dataTransfer.files[0]);
  }
});
fileInput.addEventListener('change', (e) => {
  if (e.target.files.length > 0) {
    handleFile(e.target.files[0]);
  }
});

// Drag and drop accessibility keybinds
dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    fileInput.click();
  }
});

// Background Removal Checkbox
toggleRemoveBg.addEventListener('change', async (e) => {
  state.removeBg = e.target.checked;
  if (state.removeBg && !state.bgRemovedImage) {
    await runBackgroundRemoval();
  } else {
    processImage();
  }
});

// Scale Button Clicks
scaleButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    scaleButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.scale = parseInt(btn.dataset.scale, 10);
    
    if (state.originalImage) {
      state.targetWidth = Math.round(state.originalImage.naturalWidth * state.scale);
      state.targetHeight = Math.round(state.originalImage.naturalHeight * state.scale);
      updateDimensionInputs();
      processImage();
    }
  });
});

// Custom Width / Height Input changes
inputWidth.addEventListener('input', () => {
  if (!state.originalImage) return;
  let val = parseInt(inputWidth.value, 10);
  if (isNaN(val) || val <= 0) return;
  
  state.targetWidth = val;
  if (state.maintainAspectRatio) {
    const ratio = state.originalImage.naturalHeight / state.originalImage.naturalWidth;
    state.targetHeight = Math.round(val * ratio);
    inputHeight.value = state.targetHeight;
  }
  // Clear active scale factor badge since custom scale is active
  clearScaleActiveBadge();
  processImage();
});

inputHeight.addEventListener('input', () => {
  if (!state.originalImage) return;
  let val = parseInt(inputHeight.value, 10);
  if (isNaN(val) || val <= 0) return;
  
  state.targetHeight = val;
  if (state.maintainAspectRatio) {
    const ratio = state.originalImage.naturalWidth / state.originalImage.naturalHeight;
    state.targetWidth = Math.round(val * ratio);
    inputWidth.value = state.targetWidth;
  }
  clearScaleActiveBadge();
  processImage();
});

toggleAspectRatio.addEventListener('change', (e) => {
  state.maintainAspectRatio = e.target.checked;
});

// Connect Sliders to State and Processing
Object.keys(sliders).forEach(key => {
  const sliderObj = sliders[key];
  sliderObj.input.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    sliderObj.val.textContent = (val > 0 && key !== 'quality' ? '+' : '') + val + sliderObj.unit;
    state[key] = val;
    
    if (key !== 'quality') {
      // Re-run canvas image processing logic
      processImageDebounced();
    }
  });
});

// Export format selector
exportFormatRadios.forEach(radio => {
  radio.addEventListener('change', (e) => {
    const format = e.target.value;
    if (format === 'jpeg' || format === 'webp') {
      jpgQualityContainer.style.display = 'flex';
    } else {
      jpgQualityContainer.style.display = 'none';
    }
  });
});

// Change and Reset Actions
btnChangeImage.addEventListener('click', () => {
  // Reset state
  state.originalFile = null;
  state.originalImage = null;
  state.originalUrl = null;
  state.bgRemovedImage = null;
  state.removeBg = false;
  state.scale = 1;
  state.targetWidth = 0;
  state.targetHeight = 0;
  
  toggleRemoveBg.checked = false;
  resetSliders();
  
  workspaceActive.classList.add('hidden');
  dropzone.classList.remove('hidden');
  fileInput.value = '';
  btnDownload.disabled = true;
});

btnResetFilters.addEventListener('click', () => {
  resetSliders();
  processImage();
});

// Before/After comparison slider handle movement
let isDraggingSlider = false;

function setSliderPosition(clientX) {
  const rect = splitContainer.getBoundingClientRect();
  const position = ((clientX - rect.left) / rect.width) * 100;
  state.sliderPosition = Math.max(0, Math.min(100, position));
  
  // Update UI Elements
  splitHandle.style.left = `${state.sliderPosition}%`;
  originalSide.style.clipPath = `polygon(0 0, ${state.sliderPosition}% 0, ${state.sliderPosition}% 100%, 0 100%)`;
  splitHandle.setAttribute('aria-valuenow', Math.round(state.sliderPosition));
}

splitHandle.addEventListener('mousedown', () => isDraggingSlider = true);
window.addEventListener('mouseup', () => isDraggingSlider = false);
window.addEventListener('mousemove', (e) => {
  if (isDraggingSlider) {
    setSliderPosition(e.clientX);
  }
});

// Touch support for comparison slider
splitHandle.addEventListener('touchstart', () => isDraggingSlider = true);
window.addEventListener('touchend', () => isDraggingSlider = false);
window.addEventListener('touchmove', (e) => {
  if (isDraggingSlider && e.touches.length > 0) {
    setSliderPosition(e.touches[0].clientX);
  }
});

// Keyboard control for slider
splitHandle.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') {
    state.sliderPosition = Math.max(0, state.sliderPosition - 5);
    setSliderPositionFromPct(state.sliderPosition);
  } else if (e.key === 'ArrowRight') {
    state.sliderPosition = Math.min(100, state.sliderPosition + 5);
    setSliderPositionFromPct(state.sliderPosition);
  }
});

function setSliderPositionFromPct(pct) {
  splitHandle.style.left = `${pct}%`;
  originalSide.style.clipPath = `polygon(0 0, ${pct}% 0, ${pct}% 100%, 0 100%)`;
  splitHandle.setAttribute('aria-valuenow', Math.round(pct));
}

// Download action
btnDownload.addEventListener('click', () => {
  downloadResult();
});

// -------------------------------------------------------------
// CORE LOGIC & PROCEDURES
// -------------------------------------------------------------

function handleFile(file) {
  if (!file.type.startsWith('image/')) {
    alert('Por favor, selecciona un archivo de imagen válido.');
    return;
  }
  
  showLoader('Cargando imagen...', 'Preparando lienzo de edición');
  
  state.originalFile = file;
  state.originalUrl = URL.createObjectURL(file);
  state.bgRemovedImage = null; // Reset cached removed bg
  
  const img = new Image();
  img.onload = () => {
    state.originalImage = img;
    imgOriginal.src = state.originalUrl;
    
    // Set initial target sizes
    state.targetWidth = img.naturalWidth;
    state.targetHeight = img.naturalHeight;
    updateDimensionInputs();
    
    // UI toggle
    dropzone.classList.add('hidden');
    workspaceActive.classList.remove('hidden');
    btnDownload.disabled = false;
    
    // Reset comparison slider position to center
    state.sliderPosition = 50;
    setSliderPositionFromPct(50);
    
    // Process initial render
    processImage();
    hideLoader();
  };
  img.src = state.originalUrl;
}

// Background Removal Process
async function runBackgroundRemoval() {
  if (!state.originalFile) return;
  
  showLoader('Quitando Fondo con IA...', 'Descargando modelo neuronal y procesando (esto puede tardar unos segundos la primera vez)...');
  
  try {
    // Enable progress updates
    const config = {
      progress: (key, current, total) => {
        if (total) {
          const pct = Math.round((current / total) * 100);
          loaderDesc.textContent = `Descargando recursos de IA: ${pct}%`;
          loaderProgress.style.width = `${pct}%`;
        }
      }
    };
    
    const imageBlob = await removeBackground(state.originalFile, config);
    
    // Convert output blob to Image
    const bgUrl = URL.createObjectURL(imageBlob);
    const bgImg = new Image();
    
    await new Promise((resolve, reject) => {
      bgImg.onload = () => {
        state.bgRemovedImage = bgImg;
        resolve();
      };
      bgImg.onerror = reject;
      bgImg.src = bgUrl;
    });
    
    processImage();
  } catch (error) {
    console.error('Error removing background:', error);
    alert('No se pudo quitar el fondo utilizando el motor local. Asegúrate de tener suficiente memoria RAM y conexión a internet en el primer uso.');
    state.removeBg = false;
    toggleRemoveBg.checked = false;
  } finally {
    hideLoader();
  }
}

// Debounce processing for sliders to prevent UI lagging
let debounceTimeout = null;
function processImageDebounced() {
  if (debounceTimeout) clearTimeout(debounceTimeout);
  debounceTimeout = setTimeout(() => {
    processImage();
  }, 100);
}

// Main Canvas Rendering Pipeline
function processImage() {
  if (!state.originalImage) return;
  
  const width = state.targetWidth;
  const height = state.targetHeight;
  
  // Set dimensions badge
  dimensionsBadge.textContent = `${width} × ${height} px`;
  
  // Set output canvas size
  canvasProcessed.width = width;
  canvasProcessed.height = height;
  
  const ctx = canvasProcessed.getContext('2d');
  
  // Disable smoothing for sharpest pixel results if using nearest-neighbor (1x scaling doesn't need it)
  // Let's use high-quality rendering for smooth upscaling
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  
  // Source Image is either original or background removed
  const baseImg = (state.removeBg && state.bgRemovedImage) ? state.bgRemovedImage : state.originalImage;
  
  // Draw base image scaled to target width/height
  ctx.drawImage(baseImg, 0, 0, width, height);
  
  // Extract pixels for manual filtration
  let imageData = ctx.getImageData(0, 0, width, height);
  let processedData = ctx.createImageData(width, height);
  
  // Copy alpha & structures first
  processedData.data.set(imageData.data);
  
  // Apply Denoise (Box blur approximation)
  if (state.denoise > 0) {
    applyDenoise(imageData, processedData, width, height, state.denoise / 100);
    // Swap buffer so next filter operates on the denoised result
    imageData.data.set(processedData.data);
  }
  
  // Apply Sharpen (Convolution Matrix)
  if (state.sharpen > 0) {
    applySharpen(imageData, processedData, width, height, state.sharpen / 100);
    // Swap buffer
    imageData.data.set(processedData.data);
  }
  
  // Apply Brightness, Contrast & Saturation (point operations)
  if (state.brightness !== 0 || state.contrast !== 0 || state.saturation !== 0) {
    applyColorAdjustments(processedData, width, height, state.brightness, state.contrast, state.saturation);
  }
  
  // Put pixels back to canvas
  ctx.putImageData(processedData, 0, 0);
}

// -------------------------------------------------------------
// ENHANCEMENT ALGORITHMS (CANVAS MANIPULATION)
// -------------------------------------------------------------

function applySharpen(srcData, dstData, width, height, strength) {
  const src = srcData.data;
  const dst = dstData.data;
  
  // Laplacian Sharpen Kernel:
  // [  0, -a,  0 ]
  // [ -a, 1+4a, -a ]
  // [  0, -a,  0 ]
  // strength maps 0-1 to kernel strength 0.0 to 1.5
  const amount = strength * 1.5;
  const w1 = -amount;
  const w5 = 1 + 4 * amount;
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      
      for (let c = 0; c < 3; c++) { // R, G, B channels
        const val = src[idx + c] * w5 +
                    (src[idx - 4 + c] +
                     src[idx + 4 + c] +
                     src[idx - width * 4 + c] +
                     src[idx + width * 4 + c]) * w1;
        
        dst[idx + c] = Math.min(255, Math.max(0, val));
      }
      // Preserve alpha channel
      dst[idx + 3] = src[idx + 3];
    }
  }
}

function applyDenoise(srcData, dstData, width, height, strength) {
  const src = srcData.data;
  const dst = dstData.data;
  const amount = strength * 0.8; // Clamp intensity slightly to avoid heavy blurring
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      
      for (let c = 0; c < 3; c++) {
        // 3x3 Average blur
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            sum += src[((y + ky) * width + (x + kx)) * 4 + c];
          }
        }
        const blurred = sum / 9;
        const orig = src[idx + c];
        dst[idx + c] = orig * (1 - amount) + blurred * amount;
      }
      dst[idx + 3] = src[idx + 3];
    }
  }
}

function applyColorAdjustments(data, width, height, brightness, contrast, saturation) {
  const d = data.data;
  const b = brightness * 1.28; // brightness shift [-128, 128]
  
  // contrast factor formula
  const cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  
  // saturation scale factor
  const sFactor = saturation >= 0 ? 1 + (saturation / 100) : 1 + (saturation / 100);
  
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i+1];
    let bVal = d[i+2];
    
    // Brightness
    if (brightness !== 0) {
      r += b;
      g += b;
      bVal += b;
    }
    
    // Contrast
    if (contrast !== 0) {
      r = (r - 128) * cFactor + 128;
      g = (g - 128) * cFactor + 128;
      bVal = (bVal - 128) * cFactor + 128;
    }
    
    // Saturation (using standard luminance weights)
    if (saturation !== 0) {
      const luminance = 0.299 * r + 0.587 * g + 0.114 * bVal;
      r = luminance + (r - luminance) * sFactor;
      g = luminance + (g - luminance) * sFactor;
      bVal = luminance + (bVal - luminance) * sFactor;
    }
    
    // Apply bounds clamp
    d[i] = Math.min(255, Math.max(0, r));
    d[i+1] = Math.min(255, Math.max(0, g));
    d[i+2] = Math.min(255, Math.max(0, bVal));
  }
}

// -------------------------------------------------------------
// INTERFACE HELPERS
// -------------------------------------------------------------

function showLoader(title, description) {
  loaderTitle.textContent = title;
  loaderDesc.textContent = description;
  loaderProgress.style.width = '0%';
  loaderOverlay.classList.remove('hidden');
}

function hideLoader() {
  loaderOverlay.classList.add('hidden');
}

function updateDimensionInputs() {
  if (!state.originalImage) return;
  inputWidth.value = state.targetWidth;
  inputHeight.value = state.targetHeight;
}

function clearScaleActiveBadge() {
  scaleButtons.forEach(btn => btn.classList.remove('active'));
  state.scale = 0; // custom scale mode
}

function resetSliders() {
  state.sharpen = 0;
  state.denoise = 0;
  state.brightness = 0;
  state.contrast = 0;
  state.saturation = 0;
  
  Object.keys(sliders).forEach(key => {
    if (key === 'quality') {
      sliders[key].input.value = 90;
      sliders[key].val.textContent = '90%';
      state[key] = 90;
    } else {
      sliders[key].input.value = 0;
      sliders[key].val.textContent = '0%';
    }
  });
}

function downloadResult() {
  if (!state.originalFile) return;
  
  // Find selected format
  let format = 'png';
  exportFormatRadios.forEach(radio => {
    if (radio.checked) format = radio.value;
  });
  
  let mimeType = 'image/png';
  let ext = '.png';
  let quality = undefined;
  
  if (format === 'jpeg') {
    mimeType = 'image/jpeg';
    ext = '.jpg';
    quality = state.quality / 100;
  } else if (format === 'webp') {
    mimeType = 'image/webp';
    ext = '.webp';
    quality = state.quality / 100;
  }
  
  const dataUrl = canvasProcessed.toDataURL(mimeType, quality);
  
  // Trigger virtual download link
  const link = document.createElement('a');
  const origName = state.originalFile.name.substring(0, state.originalFile.name.lastIndexOf('.')) || 'imagen';
  
  link.download = `${origName}_claritycut${ext}`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
