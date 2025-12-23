import React from 'react';
import { SectionData } from '../../types';

interface ColumnsSectionProps {
  data: SectionData;
  isSelected?: boolean;
  onClick?: () => void;
  onElementSelect?: (key: string) => void;
}

const ColumnsSection: React.FC<ColumnsSectionProps> = ({ data, isSelected, onClick, onElementSelect }) => {
  const { title } = data.settings;
  // Safely access columns, ignoring the strict type definition to allow for legacy data structure (array of objects)
  // The 'columns' property in SectionSettings is typed as ResponsiveValue<number>, but here it's used as content array.
  const columns = (data.settings as any).columns;

  // Ensure columns exist and is an array, default to 3 if empty/undefined/number
  const cols = Array.isArray(columns) ? columns : [
    { title: "Free Shipping", text: "On all orders over $50" },
    { title: "24/7 Support", text: "We are here to help" },
    { title: "Secure Payment", text: "100% secure checkout" }
  ];

  const handleElementClick = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    if (onElementSelect) onElementSelect(key);
    else if (onClick) onClick();
  };

  return (
    <div 
      onClick={onClick}
      className={`py-16 bg-gray-50 cursor-pointer group/section
        ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:ring-2 hover:ring-blue-500 hover:ring-offset-2 hover:ring-opacity-50'}`}
    >
      <div className="container mx-auto px-6">
        <div onClick={(e) => handleElementClick(e, 'title')} className="inline-block w-full">
             {title && <h3 className="text-2xl font-bold text-center mb-12 p-2 -m-2 rounded hover:ring-2 hover:ring-blue-400 hover:bg-gray-100">{title}</h3>}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {cols.map((col: any, idx: number) => (
            <div 
                key={idx} 
                onClick={(e) => handleElementClick(e, 'columns')}
                className="text-center p-6 bg-white rounded-lg shadow-sm border border-gray-100 transition-all duration-300 hover:-translate-y-2 hover:shadow-xl hover:border-blue-400 hover:ring-2 hover:ring-blue-400 group cursor-pointer"
            >
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 text-blue-600 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12">
                ★
              </div>
              <h4 className="text-lg font-semibold mb-2">{col.title || "Feature Title"}</h4>
              <p className="text-gray-500">{col.text || "Short description about this feature."}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ColumnsSection;