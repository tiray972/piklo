import React from 'react';
import { SectionData } from '../../types';

interface ImageTextSectionProps {
  data: SectionData;
  isSelected?: boolean;
  onClick?: () => void;
  onElementSelect?: (key: string) => void;
}

const ImageTextSection: React.FC<ImageTextSectionProps> = ({ data, isSelected, onClick, onElementSelect }) => {
  const { title, content, imagePosition, image } = data.settings;
  
  const isImageRight = imagePosition === 'right';

  const handleElementClick = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    if (onElementSelect) onElementSelect(key);
    else if (onClick) onClick();
  };

  return (
    <div 
      onClick={onClick}
      className={`py-16 bg-white cursor-pointer group/section
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-offset-2 hover:ring-opacity-50'}`}
    >
      <div className={`container mx-auto px-6 flex flex-col md:flex-row items-center gap-12 ${isImageRight ? 'md:flex-row-reverse' : ''}`}>
        
        {/* Image Element */}
        <div 
            className="flex-1 w-full overflow-hidden rounded-xl shadow-lg relative group/image hover:ring-2 hover:ring-blue-400 cursor-pointer"
            onClick={(e) => handleElementClick(e, 'image')}
        >
           <img 
            src={image || "https://picsum.photos/600/600"} 
            alt="Feature" 
            className="w-full h-[400px] object-cover transition-transform duration-500 group-hover/image:scale-110"
          />
        </div>

        <div className="flex-1 space-y-6">
          {/* Title Element */}
          <div 
            className="p-2 -m-2 rounded hover:ring-2 hover:ring-blue-400 hover:bg-gray-50 cursor-pointer"
            onClick={(e) => handleElementClick(e, 'title')}
          >
              <h3 className="text-3xl font-bold text-gray-900">{title || "Our Story"}</h3>
          </div>

          {/* Content Element */}
          <div 
            className="p-2 -m-2 rounded hover:ring-2 hover:ring-blue-400 hover:bg-gray-50 cursor-pointer"
            onClick={(e) => handleElementClick(e, 'content')}
          >
              <p className="text-gray-600 leading-relaxed text-lg">
                {content || "Share information about your brand with your customers."}
              </p>
          </div>

          <button className="text-blue-600 font-medium hover:underline flex items-center gap-2 transition-transform duration-300 hover:translate-x-2">
            Learn more &rarr;
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageTextSection;
