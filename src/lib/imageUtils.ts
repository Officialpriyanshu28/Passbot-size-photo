export const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.setAttribute('crossOrigin', 'anonymous'); // needed to avoid cross-origin issues on CodeSandbox
    image.src = url;
  });

export function getRadianAngle(degreeValue: number) {
  return (degreeValue * Math.PI) / 180;
}

/**
 * Returns the new bounding area of a rotated rectangle.
 */
export function rotateSize(width: number, height: number, rotation: number) {
  const rotRad = getRadianAngle(rotation);

  return {
    width:
      Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
    height:
      Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
  };
}

/**
 * This function was adapted from the one in the react-easy-crop's example
 */
export async function getCroppedImg(
  imageSrc: string,
  pixelCrop: { x: number; y: number; width: number; height: number },
  rotation = 0,
  flip = { horizontal: false, vertical: false },
  filters = { brightness: 100, contrast: 100, saturation: 100, exposure: 100, warmth: 0, grayscale: 0, backgroundColor: 'transparent', bgThreshold: 0, edgeSoftness: 2 }
): Promise<string | null> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return null;
  }

  const rotRad = getRadianAngle(rotation);

  // calculate bounding box of the rotated image
  const { width: bBoxWidth, height: bBoxHeight } = rotateSize(
    image.width,
    image.height,
    rotation
  );

  // set canvas size to match the bounding box
  canvas.width = bBoxWidth;
  canvas.height = bBoxHeight;

  // translate canvas context to a central point to allow rotating and flipping around the center
  ctx.translate(bBoxWidth / 2, bBoxHeight / 2);
  ctx.rotate(rotRad);
  ctx.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1);
  ctx.translate(-image.width / 2, -image.height / 2);

  // draw rotated image
  ctx.drawImage(image, 0, 0);

  // croppedAreaPixels values are bounding box relative
  // extract the cropped image using these values
  const data = ctx.getImageData(
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height
  );

  // set canvas width to final desired crop size
  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  // paste generated rotate image with correct offsets for x,y crop values.
  ctx.putImageData(data, 0, 0);

  // AI Background replacement using MediaPipe Selfie Segmentation
  if (filters.backgroundColor !== 'transparent') {
    try {
      // Import MediaPipe dynamically to avoid blocking
      const { SelfieSegmentation } = await import('@mediapipe/selfie_segmentation');
      
      const selfieSegmentation = new SelfieSegmentation({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`;
        },
      });

      selfieSegmentation.setOptions({
        modelSelection: 0, // 0 for general (usually better for close-up portraits), 1 for landscape
      });

      let segmentationResult: any = null;
      const resultsPromise = new Promise((resolve) => {
        selfieSegmentation.onResults((results) => {
          segmentationResult = results;
          resolve(results);
        });
      });

      await selfieSegmentation.send({ image: canvas });
      await resultsPromise;

      if (segmentationResult) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;
        const tempCtx = tempCanvas.getContext('2d');
        
        if (tempCtx) {
          // 1. Draw the original image
          tempCtx.drawImage(canvas, 0, 0);

          // 2. Create a mask canvas for softening
          const maskCanvas = document.createElement('canvas');
          maskCanvas.width = canvas.width;
          maskCanvas.height = canvas.height;
          const maskCtx = maskCanvas.getContext('2d');
          if (maskCtx) {
            maskCtx.drawImage(segmentationResult.segmentationMask, 0, 0, canvas.width, canvas.height);
            
            // Apply a slight blur to the mask to soften the edges (feathering)
            if (filters.edgeSoftness > 0 && 'filter' in maskCtx) {
              maskCtx.filter = `blur(${filters.edgeSoftness}px)`;
              const blurCanvas = document.createElement('canvas');
              blurCanvas.width = canvas.width;
              blurCanvas.height = canvas.height;
              blurCanvas.getContext('2d')?.drawImage(maskCanvas, 0, 0);
              maskCtx.filter = 'none';
              maskCtx.clearRect(0, 0, canvas.width, canvas.height);
              maskCtx.drawImage(blurCanvas, 0, 0);
            }
          }

          // 3. Use the mask to extract the person
          tempCtx.globalCompositeOperation = 'destination-in';
          tempCtx.drawImage(maskCanvas, 0, 0);

          // 4. Draw the person over the new background
          const finalCanvas = document.createElement('canvas');
          finalCanvas.width = canvas.width;
          finalCanvas.height = canvas.height;
          const finalCtx = finalCanvas.getContext('2d');
          if (finalCtx) {
            finalCtx.fillStyle = filters.backgroundColor;
            finalCtx.fillRect(0, 0, canvas.width, canvas.height);
            finalCtx.drawImage(tempCanvas, 0, 0);
            
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(finalCanvas, 0, 0);
          }
        }
      }
      
      await selfieSegmentation.close();
    } catch (error) {
      console.error('AI Background Removal failed, falling back to thresholding:', error);
      // Fallback to simple thresholding if AI fails
      if (filters.bgThreshold > 0) {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixelData = imageData.data;
        const targetR = parseInt(filters.backgroundColor.slice(1, 3), 16);
        const targetG = parseInt(filters.backgroundColor.slice(3, 5), 16);
        const targetB = parseInt(filters.backgroundColor.slice(5, 7), 16);
        const threshold = 255 - (filters.bgThreshold * 2.55);

        for (let i = 0; i < pixelData.length; i += 4) {
          const r = pixelData[i];
          const g = pixelData[i + 1];
          const b = pixelData[i + 2];
          const luminance = (r + g + b) / 3;
          if (luminance > threshold) {
            pixelData[i] = targetR;
            pixelData[i + 1] = targetG;
            pixelData[i + 2] = targetB;
          }
        }
        ctx.putImageData(imageData, 0, 0);
      }
    }
  }

  // Apply filters
  const filterCanvas = document.createElement('canvas');
  filterCanvas.width = canvas.width;
  filterCanvas.height = canvas.height;
  const filterCtx = filterCanvas.getContext('2d');
  if (filterCtx) {
    // Combine brightness and exposure
    const combinedBrightness = (filters.brightness / 100) * (filters.exposure / 100) * 100;
    
    // Warmth simulation using sepia and hue-rotate
    const warmthFilter = filters.warmth > 0 
      ? `sepia(${filters.warmth}%) hue-rotate(${-filters.warmth / 4}deg)` 
      : `hue-rotate(${-filters.warmth / 2}deg) saturate(${100 - filters.warmth}%)`;

    filterCtx.filter = `
      brightness(${combinedBrightness}%) 
      contrast(${filters.contrast}%) 
      saturate(${filters.saturation}%) 
      grayscale(${filters.grayscale}%)
      ${filters.warmth !== 0 ? warmthFilter : ''}
    `.trim();
    
    filterCtx.drawImage(canvas, 0, 0);
    return filterCanvas.toDataURL('image/jpeg', 0.95);
  }

  // As Base64 string
  return canvas.toDataURL('image/jpeg', 0.95);
}

export async function generatePrintSheet(
  croppedImageSrc: string,
  photoWidthMm: number,
  photoHeightMm: number,
  sheetWidthMm: number,
  sheetHeightMm: number,
  marginMm = 5,
  spacingMm = 2
): Promise<string | null> {
  const photo = await createImage(croppedImageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  // Use 300 DPI for printing
  const DPI = 300;
  const mmToPx = (mm: number) => (mm * DPI) / 25.4;

  canvas.width = mmToPx(sheetWidthMm);
  canvas.height = mmToPx(sheetHeightMm);

  // Fill white background
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const photoWidthPx = mmToPx(photoWidthMm);
  const photoHeightPx = mmToPx(photoHeightMm);
  const marginPx = mmToPx(marginMm);
  const spacingPx = mmToPx(spacingMm);

  const availableWidth = canvas.width - 2 * marginPx;
  const availableHeight = canvas.height - 2 * marginPx;

  const cols = Math.floor((availableWidth + spacingPx) / (photoWidthPx + spacingPx));
  const rows = Math.floor((availableHeight + spacingPx) / (photoHeightPx + spacingPx));

  // Center the grid
  const gridWidth = cols * photoWidthPx + (cols - 1) * spacingPx;
  const gridHeight = rows * photoHeightPx + (rows - 1) * spacingPx;
  const startX = marginPx + (availableWidth - gridWidth) / 2;
  const startY = marginPx + (availableHeight - gridHeight) / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = startX + c * (photoWidthPx + spacingPx);
      const y = startY + r * (photoHeightPx + spacingPx);
      
      // Draw photo
      ctx.drawImage(photo, x, y, photoWidthPx, photoHeightPx);
      
      // Draw subtle border
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, photoWidthPx, photoHeightPx);
    }
  }

  return canvas.toDataURL('image/jpeg', 0.95);
}
