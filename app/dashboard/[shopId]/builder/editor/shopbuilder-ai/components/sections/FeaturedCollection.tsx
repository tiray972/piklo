import React from 'react';
import { SectionData } from '../../types';

interface FeaturedCollectionProps {
  data: SectionData;
  isSelected?: boolean;
  onClick?: () => void;
  onElementSelect?: (key: string) => void;
}

const FeaturedCollection: React.FC<FeaturedCollectionProps> = ({ data, isSelected, onClick, onElementSelect }) => {
  const { title, itemCount } = data.settings;
  const count = itemCount || 4;
  
  // Mock products
  const products = Array.from({ length: count }).map((_, i) => ({
    id: i,
    title: `Premium Product ${i + 1}`,
    price: (Math.random() * 100 + 20).toFixed(2),
    image: `https://picsum.photos/300/300?random=${i}`
  }));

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
      <div className="container mx-auto px-6">
        <div onClick={(e) => handleElementClick(e, 'title')} className="inline-block w-full">
            <h3 className="text-3xl font-bold mb-8 text-gray-900 p-2 -m-2 rounded hover:ring-2 hover:ring-blue-400 hover:bg-gray-50">{title || "Featured Collection"}</h3>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6" onClick={(e) => handleElementClick(e, 'itemCount')}>
          {products.map((p) => (
            <div key={p.id} className="group/item bg-white p-3 rounded-xl hover:shadow-lg transition-all duration-300 hover:ring-2 hover:ring-blue-400">
              <div className="overflow-hidden rounded-lg bg-gray-100 mb-4 aspect-square">
                <img 
                  src={p.image} 
                  alt={p.title} 
                  className="w-full h-full object-cover transition-transform duration-500 group-hover/item:scale-110"
                />
              </div>
              <h4 className="font-medium text-gray-900 group-hover/item:text-blue-600 transition-colors">{p.title}</h4>
              <p className="text-gray-500">${p.price}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default FeaturedCollection;
