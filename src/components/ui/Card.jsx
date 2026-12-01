import React, { forwardRef } from 'react';

const Card = forwardRef(({ children, className = '', padding = '1.75rem', hoverEffect = false, style: externalStyle = {}, ...props }, ref) => {
  const style = {
    padding,
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
    position: 'relative',
    overflow: 'hidden',
    ...externalStyle,
  };

  const combinedClasses = `glass-panel animate-fade-in ${hoverEffect ? 'card-hoverable' : ''} ${className}`.trim();

  return (
    <div 
      ref={ref}
      className={combinedClasses} 
      style={style} 
      {...props}
    >
      {children}
    </div>
  );
});

Card.displayName = 'Card';

export default Card;
