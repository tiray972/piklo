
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

const CTASection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected, isMobileView }) => {
  const { settings, blocks } = data;

  const bgStyle = settings.background?.type === 'image' 
    ? { backgroundImage: `url(${settings.background.value})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: settings.background?.value || '#2563eb' };

  const paddingStyle = { 
    paddingTop: `${(settings.padding?.top || 24) * 4}px`, 
    paddingBottom: `${(settings.padding?.bottom || 24) * 4}px` 
  };
  
  return (
    <div 
      id={data.id}
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative group/section transition-all
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2 z-10' : 'hover:ring-2 hover:ring-blue-500 hover:ring-opacity-50'}
      `}
      style={{ ...bgStyle, ...paddingStyle }}
    >
      {/* Overlay for image background */}
      {settings.background?.type === 'image' && settings.background?.overlay && (
         <div className="absolute inset-0 bg-black/50" style={{ backgroundColor: settings.background.overlay }}></div>
      )}

      <div className="relative z-10 max-w-4xl mx-auto px-6 flex flex-col items-center text-center gap-6">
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
  );
};

export default CTASection;
