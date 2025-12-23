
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

const RichTextSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected, isMobileView }) => {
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
      className={`relative group/section transition-colors duration-300
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-offset-2 hover:ring-opacity-50'}
      `}
      style={{ ...bgStyle, ...paddingStyle }}
    >
      <div className={`container mx-auto max-w-3xl flex flex-col gap-4 items-center`}>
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

export default RichTextSection;
