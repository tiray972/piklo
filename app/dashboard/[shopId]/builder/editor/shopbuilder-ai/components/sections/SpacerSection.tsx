
import React from 'react';
import { SectionData } from '../../types';

interface Props {
  data: SectionData;
  selectedBlockId: string | null;
  onSectionClick: () => void;
  onBlockClick: (blockId: string) => void;
  isSelected: boolean;
  isMobileView?: boolean;
}

const SpacerSection: React.FC<Props> = ({ data, onSectionClick, isSelected, isMobileView }) => {
  const { settings } = data;
  
  const heightValue = typeof settings.height === 'object' 
    ? (isMobileView ? settings.height.mobile : settings.height.desktop) 
    : (settings.height || '50px');
  
  const bgStyle = { backgroundColor: settings.background?.value || 'transparent' };

  return (
    <div 
      id={data.id}
      onClick={(e) => { e.stopPropagation(); onSectionClick(); }}
      className={`relative group/section transition-all
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2 z-10' : 'hover:ring-2 hover:ring-blue-500 hover:ring-opacity-50'}
      `}
      style={{ ...bgStyle, height: heightValue }}
    >
        {/* Visual helper when selected to see the spacer if transparent */}
        {isSelected && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="border border-dashed border-blue-300 w-full h-px"></div>
                <span className="absolute bg-blue-100 text-blue-600 text-[10px] px-1 rounded">{heightValue}</span>
            </div>
        )}
    </div>
  );
};

export default SpacerSection;
