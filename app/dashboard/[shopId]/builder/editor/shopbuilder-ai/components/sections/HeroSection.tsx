
import React from 'react';
import { SectionData } from '../../types';
import { BlockRenderer } from '../blocks/BlockRenderer';

interface Props {
  data: SectionData;
  selectedBlockId: string | null;
  onSectionClick: () => void;
  onBlockClick: (blockId: string) => void;
  isSelected: boolean;
  isMobileView?: boolean;
}

const HeroSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected, isMobileView }) => {
  const { settings, blocks } = data;
  
  const isVideo = settings.background?.type === 'video';

  const bgStyle = settings.background?.type === 'image' 
    ? { backgroundImage: `url(${settings.background.value})` }
    : !isVideo ? { backgroundColor: settings.background?.value || '#000000' } : {};

  // Responsive Height Logic
  const heightObj = typeof settings.layout?.minHeight === 'object' ? settings.layout.minHeight : { desktop: settings.layout?.minHeight, mobile: '500px' };
  const height = isMobileView ? heightObj.mobile : (heightObj.desktop || '600px');

  // Alignment
  const alignment = settings.layout?.verticalAlign || 'center';
  const alignItemsMap: Record<string, string> = {
    'start': 'flex-start',
    'center': 'center',
    'end': 'flex-end'
  };
  const alignItems = alignItemsMap[alignment] || 'center';
  
  return (
    <div 
      id={data.id}
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative w-full flex flex-col justify-center bg-cover bg-center transition-all group/section cursor-pointer overflow-hidden
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-offset-2 hover:ring-opacity-50'}
      `}
      style={{ ...bgStyle, minHeight: height }}
    >
      {/* Background Video */}
      {isVideo && settings.background?.value && (
        <video 
          key={settings.background.value} // CRITICAL: Forces React to re-mount the video element when URL changes
          autoPlay 
          muted 
          loop 
          playsInline 
          className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none"
          src={settings.background.value} // Use src directly on video tag for better React compatibility
        >
        </video>
      )}

      {/* Overlay */}
      <div className="absolute inset-0 bg-black/40 z-0 pointer-events-none" style={{ backgroundColor: settings.background?.overlay }}></div>

      <div className={`relative z-10 container mx-auto px-6 flex flex-col h-full justify-center`}>
         <div className="flex flex-col gap-4 w-full" style={{ alignItems }}>
            {blocks.map(block => (
              <BlockRenderer 
                key={block.id}
                block={block} 
                isSelected={selectedBlockId === block.id}
                selectedBlockId={selectedBlockId}
                onClick={onBlockClick}
                isMobileView={isMobileView}
              />
            ))}
         </div>
      </div>
    </div>
  );
};

export default HeroSection;
