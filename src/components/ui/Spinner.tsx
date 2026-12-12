import Icon from './Icon';
interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = {
  sm: 16,
  md: 32,
  lg: 48,
};

export default function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  return (
    <Icon name="sync" size={sizes[size]} className={`animate-spin ${className}`} />
  );
}
