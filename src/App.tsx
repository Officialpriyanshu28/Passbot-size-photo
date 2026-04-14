import React, { useState, useCallback, useRef, useEffect } from 'react';
import Cropper, { Area, Point } from 'react-easy-crop';
import { 
  Sun,
  Contrast as ContrastIcon,
  Droplets,
  Thermometer,
  Zap,
  RefreshCcw,
  Upload, 
  Crop, 
  Settings2, 
  Download, 
  Printer, 
  RotateCcw, 
  RotateCw, 
  FlipHorizontal, 
  Check,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  CheckCircle2,
  Trash2,
  Maximize,
  Sparkles,
  Wand2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';

import { PASSPORT_SIZES, PRINT_SHEETS, BACKGROUND_COLORS, PassportSize, PrintSheet, BackgroundColor } from './types';
import { getCroppedImg, generatePrintSheet } from './lib/imageUtils';

type Step = 'upload' | 'crop' | 'adjust' | 'preview';

export default function App() {
  const [step, setStep] = useState<Step>('upload');
  const [image, setImage] = useState<string | null>(null);
  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [printSheetImage, setPrintSheetImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [isCentering, setIsCentering] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  
  // Crop state
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flip, setFlip] = useState({ horizontal: false, vertical: false });
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  
  // Settings state
  const [selectedSize, setSelectedSize] = useState<PassportSize>(PASSPORT_SIZES[0]);
  const [customWidth, setCustomWidth] = useState(35);
  const [customHeight, setCustomHeight] = useState(45);
  const [selectedSheet, setSelectedSheet] = useState<PrintSheet>(PRINT_SHEETS[0]);
  
  // Filter state
  const [filters, setFilters] = useState({
    brightness: 100,
    contrast: 100,
    saturation: 100,
    exposure: 100,
    warmth: 0,
    grayscale: 0,
    backgroundColor: 'transparent',
    bgThreshold: 0,
    edgeSoftness: 2,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update preview when background filters change
  useEffect(() => {
    const updatePreview = async () => {
      if (step === 'adjust' && image && croppedAreaPixels) {
        if (filters.backgroundColor !== 'transparent') {
          setIsRemovingBg(true);
        }
        try {
          const cropped = await getCroppedImg(
            image,
            croppedAreaPixels,
            rotation,
            flip,
            { ...filters, brightness: 100, contrast: 100, saturation: 100, exposure: 100, warmth: 0, grayscale: 0 }
          );
          setCroppedImage(cropped);
        } finally {
          setIsRemovingBg(false);
        }
      }
    };

    const timer = setTimeout(updatePreview, 300);
    return () => clearTimeout(timer);
  }, [filters.backgroundColor, filters.bgThreshold, filters.edgeSoftness, step, image, croppedAreaPixels, rotation, flip]);

  // Auto-adjust lighting based on background
  useEffect(() => {
    if (filters.backgroundColor !== 'transparent') {
      // Subtle adjustments to match background
      const isBlue = filters.backgroundColor.includes('ab') || filters.backgroundColor.includes('e6');
      const isGrey = filters.backgroundColor.includes('ec');
      
      setFilters(f => ({
        ...f,
        warmth: isBlue ? -10 : isGrey ? -5 : 0,
        brightness: f.brightness === 100 ? 105 : f.brightness // Slight boost for contrast
      }));
    }
  }, [filters.backgroundColor]);

  const handleSmartCenter = async () => {
    if (!image) return;
    setIsCentering(true);
    
    try {
      const { FaceDetection } = await import('@mediapipe/face_detection');
      const faceDetection = new FaceDetection({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}`,
      });

      faceDetection.setOptions({
        model: 'short',
        minDetectionConfidence: 0.5,
      });

      const img = new Image();
      img.src = image;
      await new Promise(resolve => img.onload = resolve);

      let detection: any = null;
      faceDetection.onResults((results) => {
        if (results.detections.length > 0) {
          detection = results.detections[0].boundingBox;
        }
      });

      await faceDetection.send({ image: img });

      if (detection) {
        // Calculate new crop to center the face
        // detection is in normalized coordinates (0-1)
        const faceCenterX = detection.xCenter + detection.width / 2;
        const faceCenterY = detection.yCenter + detection.height / 2;
        
        // Set zoom to fit face with some padding (target ~50% of height)
        const newZoom = Math.min(3, Math.max(1, 0.5 / detection.height));
        setZoom(newZoom);
        
        // Center the crop
        // react-easy-crop's crop is the offset from the center of the image
        // in pixels, but it's often easier to think in percentages if using that mode
        // By default it uses pixels. We need to convert normalized center to pixel offset.
        const offsetX = (0.5 - faceCenterX) * img.width;
        const offsetY = (0.5 - faceCenterY) * img.height;
        
        setCrop({
          x: offsetX * newZoom,
          y: offsetY * newZoom,
        });

        confetti({
          particleCount: 40,
          spread: 50,
          origin: { y: 0.8 },
          colors: ['#6366f1']
        });
      }
      
      await faceDetection.close();
    } catch (error) {
      console.error('Face detection failed:', error);
    } finally {
      setIsCentering(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        setImage(reader.result as string);
        setStep('crop');
      });
      reader.readAsDataURL(e.target.files[0]);
    }
  };

  const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleCropSave = async () => {
    if (image && croppedAreaPixels) {
      // Generate a clean crop without filters for the adjustment step
      const cropped = await getCroppedImg(
        image,
        croppedAreaPixels,
        rotation,
        flip,
        { brightness: 100, contrast: 100, saturation: 100, exposure: 100, warmth: 0, grayscale: 0, backgroundColor: 'transparent', bgThreshold: 0, edgeSoftness: 2 }
      );
      setCroppedImage(cropped);
      setStep('adjust');
    }
  };

  const handleGenerateSheet = async () => {
    if (image && croppedAreaPixels) {
      const width = selectedSize.id === 'custom' ? customWidth : selectedSize.widthMm;
      const height = selectedSize.id === 'custom' ? customHeight : selectedSize.heightMm;
      
      // Bake the final filters into the image before generating the sheet
      const finalCroppedImage = await getCroppedImg(
        image,
        croppedAreaPixels,
        rotation,
        flip,
        filters
      );

      if (!finalCroppedImage) return;

      if (selectedSheet.id === 'single') {
        setPrintSheetImage(finalCroppedImage);
      } else {
        const sheet = await generatePrintSheet(
          finalCroppedImage,
          width,
          height,
          selectedSheet.widthMm,
          selectedSheet.heightMm
        );
        setPrintSheetImage(sheet);
      }
      setStep('preview');
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const downloadImage = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const reset = () => {
    setImage(null);
    setCroppedImage(null);
    setPrintSheetImage(null);
    setStep('upload');
    setRotation(0);
    setZoom(1);
    setFlip({ horizontal: false, vertical: false });
    setFilters({ brightness: 100, contrast: 100, saturation: 100, exposure: 100, warmth: 0, grayscale: 0, backgroundColor: 'transparent', bgThreshold: 0, edgeSoftness: 2 });
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] font-sans text-slate-900 pb-12">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={reset}>
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
              <ImageIcon size={18} />
            </div>
            <h1 className="font-bold text-xl tracking-tight">Passport Photo Pro</h1>
          </div>
          
          <div className="flex items-center gap-4">
            {step !== 'upload' && (
              <Button variant="ghost" size="sm" onClick={reset} className="text-slate-500 hover:text-red-600">
                <Trash2 size={16} className="mr-2" />
                Start Over
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-8">
        {/* Progress Stepper */}
        <div className="mb-8 flex justify-center">
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-full border border-slate-200 shadow-sm">
            {[
              { id: 'upload', label: 'Upload', icon: Upload },
              { id: 'crop', label: 'Crop', icon: Crop },
              { id: 'adjust', label: 'Adjust', icon: Settings2 },
              { id: 'preview', label: 'Finish', icon: CheckCircle2 },
            ].map((s, idx) => {
              const isActive = step === s.id;
              const isCompleted = ['upload', 'crop', 'adjust', 'preview'].indexOf(step) > idx;
              
              return (
                <div key={s.id} className="flex items-center">
                  <div 
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-full transition-all duration-300 ${
                      isActive 
                        ? 'bg-indigo-600 text-white shadow-md' 
                        : isCompleted 
                          ? 'text-indigo-600' 
                          : 'text-slate-400'
                    }`}
                  >
                    <s.icon size={16} />
                    <span className="text-sm font-medium hidden sm:inline">{s.label}</span>
                    {isCompleted && !isActive && <Check size={14} className="ml-1" />}
                  </div>
                  {idx < 3 && <div className="w-4 h-px bg-slate-200 mx-1" />}
                </div>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {step === 'upload' && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-2xl mx-auto"
            >
              <Card className="border-dashed border-2 border-slate-200 bg-white/50 hover:bg-white transition-colors cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                    <Upload size={32} />
                  </div>
                  <h2 className="text-2xl font-bold mb-2">Upload your photo</h2>
                  <p className="text-slate-500 max-w-sm mb-8">
                    Select a high-quality portrait. We'll help you crop it to the perfect passport size.
                  </p>
                  <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 px-8">
                    Select Image
                  </Button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={onFileChange} 
                    accept="image/*" 
                    className="hidden" 
                  />
                </CardContent>
              </Card>
              
              <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  { title: 'Any Country', desc: 'Presets for USA, UK, India, EU, China and more.', icon: ImageIcon },
                  { title: 'Print Ready', desc: 'Generate 4x6" or A4 sheets with multiple copies.', icon: Printer },
                  { title: 'High Quality', desc: '300 DPI output ensures your photos look sharp.', icon: CheckCircle2 },
                ].map((feature, i) => (
                  <div key={i} className="flex flex-col items-center text-center p-4">
                    <div className="w-10 h-10 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center text-indigo-600 mb-4">
                      <feature.icon size={20} />
                    </div>
                    <h3 className="font-bold mb-1">{feature.title}</h3>
                    <p className="text-sm text-slate-500">{feature.desc}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {step === 'crop' && image && (
            <motion.div
              key="crop"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-2">
                <Card className="overflow-hidden bg-slate-900 border-none shadow-2xl">
                  <div className="relative h-[500px] w-full">
                    <Cropper
                      image={image}
                      crop={crop}
                      zoom={zoom}
                      rotation={rotation}
                      aspect={
                        selectedSize.id === 'custom' 
                          ? customWidth / customHeight 
                          : selectedSize.widthMm / selectedSize.heightMm
                      }
                      onCropChange={setCrop}
                      onCropComplete={onCropComplete}
                      onZoomChange={setZoom}
                      onRotationChange={setRotation}
                    />
                  </div>
                  <div className="p-4 bg-slate-800 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="bg-slate-700 text-white border-slate-600 hover:bg-indigo-600 hover:border-indigo-500 min-w-[120px]"
                        onClick={handleSmartCenter}
                        disabled={isCentering}
                      >
                        {isCentering ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        ) : (
                          <Sparkles size={14} className="mr-2" />
                        )}
                        {isCentering ? 'Detecting...' : 'Smart Center'}
                      </Button>
                      <Separator orientation="vertical" className="h-6 bg-slate-600" />
                      <Button variant="ghost" size="icon" className="text-white hover:bg-slate-700" onClick={() => setRotation(r => r - 90)}>
                        <RotateCcw size={18} />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-white hover:bg-slate-700" onClick={() => setRotation(r => r + 90)}>
                        <RotateCw size={18} />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className={`text-white hover:bg-slate-700 ${flip.horizontal ? 'bg-indigo-600' : ''}`}
                        onClick={() => setFlip(f => ({ ...f, horizontal: !f.horizontal }))}
                      >
                        <FlipHorizontal size={18} />
                      </Button>
                    </div>
                    <div className="flex-1 max-w-xs flex items-center gap-4">
                      <span className="text-xs text-slate-400 uppercase font-bold">Zoom</span>
                      <Slider 
                        value={[zoom]} 
                        min={1} 
                        max={3} 
                        step={0.1} 
                        onValueChange={(vals) => setZoom(vals[0])}
                        className="flex-1"
                      />
                    </div>
                  </div>
                </Card>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Photo Size</CardTitle>
                    <CardDescription>Select standard or custom dimensions</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Country / Standard</Label>
                      <Select 
                        value={selectedSize.id} 
                        onValueChange={(val) => setSelectedSize(PASSPORT_SIZES.find(s => s.id === val)!)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select size" />
                        </SelectTrigger>
                        <SelectContent>
                          {PASSPORT_SIZES.map(size => (
                            <SelectItem key={size.id} value={size.id}>
                              {size.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-slate-500 italic">{selectedSize.description}</p>
                    </div>

                    {selectedSize.id === 'custom' && (
                      <div className="grid grid-cols-2 gap-4 pt-2">
                        <div className="space-y-2">
                          <Label>Width (mm)</Label>
                          <Input 
                            type="number" 
                            value={customWidth} 
                            min={1}
                            onChange={(e) => setCustomWidth(Math.max(1, Number(e.target.value)))} 
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Height (mm)</Label>
                          <Input 
                            type="number" 
                            value={customHeight} 
                            min={1}
                            onChange={(e) => setCustomHeight(Math.max(1, Number(e.target.value)))} 
                          />
                        </div>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="flex-col gap-3">
                    <Button className="w-full bg-indigo-600 hover:bg-indigo-700" onClick={handleCropSave}>
                      Apply Crop & Continue
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => setStep('upload')}>
                      Back to Upload
                    </Button>
                  </CardFooter>
                </Card>

                <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
                  <h4 className="font-bold text-indigo-900 text-sm mb-2 flex items-center gap-2">
                    <Settings2 size={14} />
                    Pro Tip
                  </h4>
                  <p className="text-xs text-indigo-700 leading-relaxed">
                    Ensure your face is centered and clearly visible. The eyes should be roughly in the upper third of the photo for most passport standards.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {step === 'adjust' && croppedImage && (
            <motion.div
              key="adjust"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-2 flex items-center justify-center bg-white rounded-2xl border border-slate-200 p-8 shadow-sm relative overflow-hidden">
                {isRemovingBg && (
                  <div className="absolute inset-0 z-10 bg-white/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-sm font-medium text-indigo-600">AI Background Removal...</p>
                  </div>
                )}
                <div className="relative shadow-2xl rounded-sm overflow-hidden border border-slate-200 bg-white">
                  <img 
                    src={croppedImage} 
                    alt="Cropped" 
                    className="max-h-[500px] w-auto transition-all duration-200" 
                    style={{
                      filter: showOriginal ? 'none' : `
                        brightness(${(filters.brightness / 100) * (filters.exposure / 100) * 100}%)
                        contrast(${filters.contrast}%)
                        saturate(${filters.saturation}%)
                        grayscale(${filters.grayscale}%)
                        ${filters.warmth > 0 
                          ? `sepia(${filters.warmth}%) hue-rotate(${-filters.warmth / 4}deg)` 
                          : filters.warmth < 0 
                            ? `hue-rotate(${-filters.warmth / 2}deg) saturate(${100 - filters.warmth}%)`
                            : ''
                        }
                      `
                    }}
                  />
                  {showOriginal && (
                    <div className="absolute top-2 left-2 bg-black/50 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm font-bold uppercase tracking-wider">
                      Original
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <div>
                      <CardTitle className="text-lg">Enhance Photo</CardTitle>
                      <CardDescription>Adjust lighting and colors</CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onMouseDown={() => setShowOriginal(true)}
                        onMouseUp={() => setShowOriginal(false)}
                        onMouseLeave={() => setShowOriginal(false)}
                        onTouchStart={() => setShowOriginal(true)}
                        onTouchEnd={() => setShowOriginal(false)}
                        title="Hold to see original"
                        className="text-slate-600 hover:bg-slate-100"
                      >
                        <ImageIcon size={16} />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => {
                          setFilters(f => ({
                            ...f,
                            exposure: 105,
                            brightness: 110,
                            contrast: 115,
                            saturation: 110,
                            warmth: 5
                          }));
                          confetti({ particleCount: 30, spread: 40, origin: { y: 0.8 } });
                        }}
                        title="Smart Enhance"
                        className="text-indigo-600 hover:bg-indigo-50"
                      >
                        <Wand2 size={16} />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setFilters({ brightness: 100, contrast: 100, saturation: 100, exposure: 100, warmth: 0, grayscale: 0, backgroundColor: 'transparent', bgThreshold: 0, edgeSoftness: 2 })}
                        title="Reset Filters"
                      >
                        <RefreshCcw size={16} />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-5">
                      {/* Exposure */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Zap size={14} className="text-amber-500" />
                            <Label>Exposure</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.exposure}%</span>
                        </div>
                        <Slider 
                          value={[filters.exposure]} 
                          min={50} 
                          max={150} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, exposure: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      {/* Brightness */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Sun size={14} className="text-orange-500" />
                            <Label>Brightness</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.brightness}%</span>
                        </div>
                        <Slider 
                          value={[filters.brightness]} 
                          min={50} 
                          max={150} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, brightness: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      {/* Contrast */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <ContrastIcon size={14} className="text-indigo-500" />
                            <Label>Contrast</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.contrast}%</span>
                        </div>
                        <Slider 
                          value={[filters.contrast]} 
                          min={50} 
                          max={150} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, contrast: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      {/* Saturation */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Droplets size={14} className="text-blue-500" />
                            <Label>Saturation</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.saturation}%</span>
                        </div>
                        <Slider 
                          value={[filters.saturation]} 
                          min={0} 
                          max={200} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, saturation: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      {/* Warmth */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Thermometer size={14} className="text-rose-500" />
                            <Label>Warmth</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.warmth > 0 ? '+' : ''}{filters.warmth}</span>
                        </div>
                        <Slider 
                          value={[filters.warmth]} 
                          min={-50} 
                          max={50} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, warmth: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      {/* Grayscale */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <ImageIcon size={14} className="text-slate-500" />
                            <Label>Black & White</Label>
                          </div>
                          <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">{filters.grayscale}%</span>
                        </div>
                        <Slider 
                          value={[filters.grayscale]} 
                          min={0} 
                          max={100} 
                          step={1}
                          onValueChange={(vals) => setFilters(f => ({ ...f, grayscale: vals[0] }))} 
                          className="py-4"
                        />
                      </div>

                      <Separator />

                      {/* Background Color */}
                      <div className="space-y-4">
                        <div className="flex items-center gap-2">
                          <ImageIcon size={14} className="text-indigo-600" />
                          <Label className="font-bold">Background Color</Label>
                        </div>
                        
                        <div className="grid grid-cols-6 gap-2">
                          {BACKGROUND_COLORS.map((bg) => (
                            <button
                              key={bg.id}
                              onClick={() => setFilters(f => ({ ...f, backgroundColor: bg.value }))}
                              className={`w-full aspect-square rounded-md border-2 transition-all ${
                                filters.backgroundColor === bg.value ? 'border-indigo-600 scale-110 shadow-md' : 'border-slate-200 hover:border-slate-300'
                              }`}
                              style={{ backgroundColor: bg.value === 'transparent' ? '#fff' : bg.value }}
                              title={bg.name}
                            >
                              {bg.id === 'none' && <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-slate-400">Orig</div>}
                            </button>
                          ))}
                        </div>

                        {filters.backgroundColor !== 'transparent' && (
                          <div className="space-y-4 pt-2">
                            <div className="space-y-2">
                              <div className="flex justify-between items-center">
                                <Label className="text-xs">Edge Softness</Label>
                                <span className="text-xs font-mono">{filters.edgeSoftness}px</span>
                              </div>
                              <Slider 
                                value={[filters.edgeSoftness]} 
                                min={0} 
                                max={10} 
                                step={0.5}
                                onValueChange={(vals) => setFilters(f => ({ ...f, edgeSoftness: vals[0] }))} 
                              />
                            </div>

                            <div className="space-y-2">
                              <div className="flex justify-between items-center">
                                <Label className="text-xs">Fallback Strength</Label>
                                <span className="text-xs font-mono">{filters.bgThreshold}%</span>
                              </div>
                              <Slider 
                                value={[filters.bgThreshold]} 
                                min={0} 
                                max={100} 
                                onValueChange={(vals) => setFilters(f => ({ ...f, bgThreshold: vals[0] }))} 
                              />
                              <p className="text-[10px] text-slate-400 leading-tight">
                                Adjust "Edge Softness" for a smoother cutout. "Fallback Strength" is used if AI fails.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <Label>Print Sheet Layout</Label>
                      <Select 
                        value={selectedSheet.id} 
                        onValueChange={(val) => setSelectedSheet(PRINT_SHEETS.find(s => s.id === val)!)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select sheet" />
                        </SelectTrigger>
                        <SelectContent>
                          {PRINT_SHEETS.map(sheet => (
                            <SelectItem key={sheet.id} value={sheet.id}>
                              {sheet.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                  <CardFooter className="flex-col gap-3">
                    <Button className="w-full bg-indigo-600 hover:bg-indigo-700" onClick={handleGenerateSheet}>
                      Generate Print Sheet
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => setStep('crop')}>
                      <ArrowLeft size={16} className="mr-2" />
                      Back to Crop
                    </Button>
                  </CardFooter>
                </Card>
              </div>
            </motion.div>
          )}

          {step === 'preview' && printSheetImage && (
            <motion.div
              key="preview"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-4xl mx-auto"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-2 space-y-6">
                  <Card className="overflow-hidden bg-slate-100 border-slate-200">
                    <div className="p-8 flex items-center justify-center min-h-[400px]">
                      <div className="bg-white shadow-2xl p-1 relative group">
                        <img src={printSheetImage} alt="Print Sheet" className="max-w-full h-auto shadow-sm" />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors pointer-events-none" />
                      </div>
                    </div>
                  </Card>
                </div>

                <div className="space-y-6">
                  <Card className="bg-indigo-600 text-white border-none shadow-xl">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <CheckCircle2 />
                        Ready to Print!
                      </CardTitle>
                      <CardDescription className="text-indigo-100">
                        Your passport photos are generated and ready for download.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="bg-white/10 p-4 rounded-lg space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="opacity-70">Photo Size:</span>
                          <span className="font-bold">{selectedSize.id === 'custom' ? `${customWidth}x${customHeight}mm` : selectedSize.name.split('(')[0]}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="opacity-70">Sheet:</span>
                          <span className="font-bold">{selectedSheet.name}</span>
                        </div>
                      </div>
                      
                      <Button 
                        className="w-full bg-white text-indigo-600 hover:bg-indigo-50 font-bold py-6"
                        onClick={() => downloadImage(printSheetImage, `passport-photo-${Date.now()}.jpg`)}
                      >
                        <Download size={20} className="mr-2" />
                        Download JPG
                      </Button>
                      
                      <Button 
                        variant="outline" 
                        className="w-full border-white/30 text-white hover:bg-white/10 py-6"
                        onClick={() => window.print()}
                      >
                        <Printer size={20} className="mr-2" />
                        Print Now
                      </Button>
                    </CardContent>
                    <CardFooter>
                      <Button variant="ghost" className="w-full text-white hover:bg-white/10" onClick={() => setStep('adjust')}>
                        <ArrowLeft size={16} className="mr-2" />
                        Make Changes
                      </Button>
                    </CardFooter>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Printing Instructions</CardTitle>
                    </CardHeader>
                    <CardContent className="text-xs text-slate-500 space-y-2">
                      <p>• Use high-quality photo paper (glossy or matte).</p>
                      <p>• Set print quality to "High" or "Best".</p>
                      <p>• Ensure "Scale to Fit" is <strong>OFF</strong>. Print at 100% scale.</p>
                      <p>• Check your country's specific background color requirements (usually white or off-white).</p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="mt-20 border-t border-slate-200 py-12 bg-white">
        <div className="max-w-5xl mx-auto px-4 text-center">
          <p className="text-slate-400 text-sm">
            © {new Date().getFullYear()} Passport Photo Pro. All processing is done locally in your browser.
          </p>
        </div>
      </footer>
    </div>
  );
}
