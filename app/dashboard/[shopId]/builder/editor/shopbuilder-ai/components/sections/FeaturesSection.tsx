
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

const FeaturesSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected, isMobileView }) => {
  const { settings, blocks } = data;

  const bgStyle = { backgroundColor: settings.background?.value || '#ffffff' };
  const paddingStyle = { 
    paddingTop: `${(settings.padding?.top || 16) * 4}px`, 
    paddingBottom: `${(settings.padding?.bottom || 16) * 4}px` 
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
      <div className="max-w-7xl mx-auto px-6 flex flex-col gap-12">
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

          {blocks.length === 0 && (
            <div className="border-2 border-dashed border-gray-300 rounded p-12 text-center text-gray-400">
              Empty Features Section. Add a Heading and a Grid Group.
            </div>
          )}
      </div>
    </div>
  );
};

export default FeaturesSection;
