import React from 'react';
import { SectionData } from '../../types';
import { BlockRenderer } from '../blocks/BlockRenderer';

interface Props {
  data: SectionData;
  selectedBlockId: string | null;
  onSectionClick: () => void;
  onBlockClick: (blockId: string) => void;
  isSelected: boolean;
}

const ContainerSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected }) => {
  const { settings, blocks } = data;
  
  // Resolve settings
  const bgStyle = settings.background?.type === 'image' 
    ? { backgroundImage: `url(${settings.background.value})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: settings.background?.value || '#ffffff' };

  // Fix: settings.layout is an object, compare settings.layout.width
  const maxWidthClass = settings.layout?.width === 'full' ? 'w-full' : 'max-w-7xl mx-auto';
  const paddingStyle = { paddingTop: `${(settings.padding?.top || 4) * 4}px`, paddingBottom: `${(settings.padding?.bottom || 4) * 4}px` };

  return (
    <div 
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative group/section transition-all ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-opacity-50'}`}
      style={{ ...bgStyle, ...paddingStyle }}
    >
      {settings.background?.overlay && (
        <div className="absolute inset-0" style={{ backgroundColor: settings.background.overlay }} />
      )}
      
      <div className={`relative z-10 px-6 ${maxWidthClass} flex flex-col`} style={{ alignItems: settings.alignment || 'flex-start' }}>
        {blocks.map(block => (
          <div key={block.id} className="w-full">
            <BlockRenderer 
              block={block} 
              isSelected={selectedBlockId === block.id}
              onClick={onBlockClick}
            />
          </div>
        ))}
        
        {blocks.length === 0 && (
          <div className="border-2 border-dashed border-gray-300 rounded p-8 text-center text-gray-400 w-full">
            Empty Container. Add blocks here.
          </div>
        )}
      </div>
    </div>
  );
};

export default ContainerSection;