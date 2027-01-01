import { useNavigate } from 'react-router-dom';
import { useToast } from './useToast';

// Navigation errors must not turn a completed login or order into a failed submission.
export default function useAppNavigate() {
  const navigate = useNavigate();
  const toast = useToast();

  async function go(to) {
    await navigate(to);
  }

  return (to) => {
    go(to).catch(() => toast.error('Impossible d’ouvrir la page demandée.'));
  };
}
