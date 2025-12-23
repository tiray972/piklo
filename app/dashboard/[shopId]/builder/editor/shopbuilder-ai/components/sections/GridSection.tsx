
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

const GridSection: React.FC<Props> = ({ data, selectedBlockId, onSectionClick, onBlockClick, isSelected }) => {
  const { settings, blocks } = data;

  const bgStyle = { backgroundColor: settings.background?.value || '#f9fafb' };
  const paddingStyle = { paddingTop: `${(settings.padding?.top || 8) * 4}px`, paddingBottom: `${(settings.padding?.bottom || 8) * 4}px` };
  
  // Responsive Columns Logic (Simplified for CSS Grid)
  const getColClass = (cols: any) => {
    if (typeof cols === 'number') return `grid-cols-1 md:grid-cols-${cols}`;
    return `grid-cols-${cols?.mobile || 1} md:grid-cols-${cols?.desktop || 3}`;
  };

  const gridClass = `grid gap-6 ${getColClass(settings.columns || 3)}`;

  return (
    <div 
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative group/section transition-all ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-opacity-50'}`}
      style={{ ...bgStyle, ...paddingStyle }}
    >
      <div className="max-w-7xl mx-auto px-6">
        {settings.title && <h2 className="text-3xl font-bold text-center mb-12">{settings.title}</h2>}
        
        <div className={gridClass}>
          {blocks.map(block => (
            <BlockRenderer 
              key={block.id}
              block={block} 
              isSelected={selectedBlockId === block.id}
              onClick={onBlockClick}
            />
          ))}
        </div>

        {blocks.length === 0 && (
          <div className="border-2 border-dashed border-gray-300 rounded p-8 text-center text-gray-400">
            Empty Grid. Add Card or Feature blocks.
          </div>
        )}
      </div>
    </div>
  );
};

export default GridSection;