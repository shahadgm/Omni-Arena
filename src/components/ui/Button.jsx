import React from 'react';

const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  style = {},
  disabled = false,
  ...props
}) => {
  const variantClass = `btn-ui-${variant}`;
  const sizeClass = size === 'sm' ? 'btn-ui-sm' : size === 'lg' ? 'btn-ui-lg' : '';
  const combinedClass = `btn-ui ${variantClass} ${sizeClass} ${className}`.trim();

  return (
    <button
      type={type}
      style={style}
      className={combinedClass}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};

export default Button;
