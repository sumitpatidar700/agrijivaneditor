import { useState, useRef, useEffect, useCallback } from 'react';
import { Rnd } from 'react-rnd';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { FiUploadCloud, FiDownload, FiPlay, FiImage, FiUser } from 'react-icons/fi';

function App() {
  const [fgImage, setFgImage] = useState(null); // Data URL for character
  const [bgImages, setBgImages] = useState([]); // Array of { id, dataUrl, file }
  const [activeBgIndex, setActiveBgIndex] = useState(0);
  
  const [fgRnd, setFgRnd] = useState({
    x: 50,
    y: 50,
    width: 200,
    height: 200
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  
  const previewContainerRef = useRef(null);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });

  // Update preview container size
  useEffect(() => {
    const updateSize = () => {
      if (previewContainerRef.current) {
        setPreviewSize({
          width: previewContainerRef.current.clientWidth,
          height: previewContainerRef.current.clientHeight
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [activeBgIndex, bgImages]);

  const handleFgUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setFgImage(ev.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleBgUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      const readers = files.map(file => {
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            resolve({
              id: Math.random().toString(36).substr(2, 9),
              dataUrl: ev.target.result,
              file: file
            });
          };
          reader.readAsDataURL(file);
        });
      });

      Promise.all(readers).then(results => {
        setBgImages(prev => [...prev, ...results]);
      });
    }
  };

  const loadImage = (src) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  };

  const handleGenerate = async () => {
    if (!fgImage || bgImages.length === 0) return;
    setIsGenerating(true);
    setProgress(0);

    try {
      const zip = new JSZip();
      const fgImgElement = await loadImage(fgImage);
      
      const containerRect = previewContainerRef.current.getBoundingClientRect();
      const containerW = containerRect.width;
      const containerH = containerRect.height;
      
      const activeBgImgElement = await loadImage(bgImages[activeBgIndex].dataUrl);
      
      // Calculate object-fit contain dimensions for the reference background
      const refImgAspect = activeBgImgElement.width / activeBgImgElement.height;
      const containerAspect = containerW / containerH;
      
      let refRenderW, refRenderH, refOffsetX, refOffsetY;
      if (refImgAspect > containerAspect) {
        refRenderW = containerW;
        refRenderH = containerW / refImgAspect;
        refOffsetX = 0;
        refOffsetY = (containerH - refRenderH) / 2;
      } else {
        refRenderH = containerH;
        refRenderW = containerH * refImgAspect;
        refOffsetY = 0;
        refOffsetX = (containerW - refRenderW) / 2;
      }

      // Calculate relative position of fg to the actual image area
      // If fg is outside the image, it might be cropped
      const relativeX = (fgRnd.x - refOffsetX) / refRenderW;
      const relativeY = (fgRnd.y - refOffsetY) / refRenderH;
      const relativeW = fgRnd.width / refRenderW;
      const relativeH = fgRnd.height / refRenderH;

      for (let i = 0; i < bgImages.length; i++) {
        const bg = bgImages[i];
        const bgImgElement = await loadImage(bg.dataUrl);
        
        const canvas = document.createElement('canvas');
        canvas.width = bgImgElement.width;
        canvas.height = bgImgElement.height;
        const ctx = canvas.getContext('2d');
        
        // Draw background
        ctx.drawImage(bgImgElement, 0, 0, bgImgElement.width, bgImgElement.height);
        
        // Calculate fg dimensions for this specific background
        const fgDrawW = relativeW * bgImgElement.width;
        const fgDrawH = relativeH * bgImgElement.height;
        const fgDrawX = relativeX * bgImgElement.width;
        const fgDrawY = relativeY * bgImgElement.height;

        // Draw foreground
        ctx.drawImage(fgImgElement, fgDrawX, fgDrawY, fgDrawW, fgDrawH);
        
        // Add to zip
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        zip.file(`edited_${bg.file.name}`, blob);
        
        setProgress(Math.round(((i + 1) / bgImages.length) * 100));
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, 'agrijivan_edited_photos.zip');
      
    } catch (err) {
      console.error("Error during generation", err);
      alert("An error occurred during generation.");
    } finally {
      setIsGenerating(false);
      setProgress(0);
    }
  };

  return (
    <div className="app-container">
      <header className="header">
        <h1>AgriJivan Editor</h1>
        <p>Batch apply a character or overlay to multiple backgrounds</p>
      </header>

      <main className="main-grid">
        <div className="glass-panel">
          <h2 className="panel-title">
            <FiUser /> 1. Character PNG
          </h2>
          <label className="upload-area">
            <input 
              type="file" 
              accept="image/png" 
              style={{ display: 'none' }} 
              onChange={handleFgUpload}
            />
            {fgImage ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                <img src={fgImage} alt="character thumbnail" style={{ maxHeight: '120px', maxWidth: '100%', objectFit: 'contain' }} />
                <p className="upload-subtext">Click to replace character</p>
              </div>
            ) : (
              <>
                <FiUploadCloud className="upload-icon" />
                <p className="upload-text">Click to upload character (PNG)</p>
                <p className="upload-subtext">Transparent background recommended</p>
              </>
            )}
          </label>
        </div>

        <div className="glass-panel">
          <h2 className="panel-title">
            <FiImage /> 2. Backgrounds
          </h2>
          <label className="upload-area">
            <input 
              type="file" 
              accept="image/*" 
              multiple
              style={{ display: 'none' }} 
              onChange={handleBgUpload}
            />
            <FiUploadCloud className="upload-icon" />
            <p className="upload-text">Click to upload background images</p>
            <p className="upload-subtext">Select multiple files</p>
          </label>
          
          {bgImages.length > 0 && (
            <div className="bg-grid">
              {bgImages.map((bg, idx) => (
                <img 
                  key={bg.id} 
                  src={bg.dataUrl} 
                  className={`bg-thumbnail ${activeBgIndex === idx ? 'selected' : ''}`}
                  onClick={() => setActiveBgIndex(idx)}
                  alt="bg-thumbnail"
                  title="Click to use as reference"
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <div className="glass-panel">
        <h2 className="panel-title">3. Position & Preview</h2>
        <div className="preview-container" ref={previewContainerRef}>
          {bgImages.length > 0 ? (
            <img 
              src={bgImages[activeBgIndex].dataUrl} 
              className="preview-bg" 
              alt="preview background"
            />
          ) : (
            <div className="empty-preview">
              <FiImage size={48} />
              <span>Upload backgrounds to preview</span>
            </div>
          )}

          {fgImage && bgImages.length > 0 && (
             <Rnd
               size={{ width: fgRnd.width,  height: fgRnd.height }}
               position={{ x: fgRnd.x, y: fgRnd.y }}
               onDragStop={(e, d) => setFgRnd({ ...fgRnd, x: d.x, y: d.y })}
               onResizeStop={(e, direction, ref, delta, position) => {
                 setFgRnd({
                   width: parseInt(ref.style.width, 10),
                   height: parseInt(ref.style.height, 10),
                   ...position,
                 });
               }}
               bounds="parent"
               className="rnd-overlay"
               lockAspectRatio={true}
             >
               <img 
                 src={fgImage} 
                 style={{ width: '100%', height: '100%', objectFit: 'contain' }} 
                 alt="character" 
                 draggable={false} 
               />
             </Rnd>
          )}
        </div>
        
        <p className="upload-subtext" style={{marginTop: '1rem', textAlign: 'center'}}>
          Drag and resize the character above. The same relative size and position will be applied to all backgrounds.
        </p>

        <div className="action-bar">
          <button 
            className="btn btn-primary" 
            onClick={handleGenerate}
            disabled={!fgImage || bgImages.length === 0 || isGenerating}
          >
            <FiPlay /> {isGenerating ? 'Generating...' : 'Generate & Download All'}
          </button>
        </div>

        {isGenerating && (
          <div className="progress-container">
            <div>Processing {progress}%</div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }}></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
