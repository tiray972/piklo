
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

const MediaTextSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected, isMobileView }) => {
  const { settings, blocks } = data;
  
  const widthClass = settings.width === 'full' ? 'w-full px-6' : 'max-w-7xl mx-auto px-6';
  
  const bgStyle = settings.background?.type === 'image' 
    ? { backgroundImage: `url(${settings.background.value})`, backgroundSize: 'cover' }
    : { backgroundColor: settings.background?.value || '#ffffff' };

  const paddingStyle = { 
    paddingTop: `${(settings.padding?.top || 16) * 4}px`, 
    paddingBottom: `${(settings.padding?.bottom || 16) * 4}px` 
  };

  // Logic Change: We rely purely on the order of blocks.
  // On Desktop: flex-row. The first block in the array appears left, the second right.
  // On Mobile: flex-col. Stacked vertically.
  const flexDirection = isMobileView ? 'flex-col' : 'flex-row';

  return (
    <div 
      id={data.id} // Added ID for scrolling
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative group/section transition-all overflow-hidden
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2 z-10' : 'hover:ring-2 hover:ring-blue-500 hover:ring-opacity-50'}
      `}
      style={{ ...bgStyle, ...paddingStyle }}
    >
      <div className={`flex ${flexDirection} items-center gap-12 ${widthClass}`}>
        
        {blocks.map(block => (
            <div key={block.id} className="flex-1 w-full min-w-0">
                 <BlockRenderer 
                    block={block}
                    isSelected={selectedBlockId === block.id}
                    selectedBlockId={selectedBlockId}
                    onClick={onBlockClick}
                    isMobileView={isMobileView}
                />
            </div>
        ))}

        {blocks.length === 0 && <div className="w-full text-center text-gray-400 italic p-4 border border-dashed rounded">Empty Section. Add an Image Block and a Group Block.</div>}

      </div>
    </div>
  );
};

export default MediaTextSection;
