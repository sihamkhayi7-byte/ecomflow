import { useEffect, useEffectEvent, useState } from 'react';

// Populate a form on mount or explicit retry. Never reset a user's edits on rerender.
export default function useFormLoad(load, populate) {
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const fetchData = useEffectEvent(load);
  const applyData = useEffectEvent(populate);

  useEffect(() => {
    let active = true;
    async function initialize() {
      const data = await fetchData();
      if (active) {
        applyData(data);
        setStatus('ready');
      }
    }
    initialize().catch(() => {
      if (active) setStatus('failed');
    });
    return () => { active = false; };
  }, [attempt]);

  const retry = () => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  };

  return { loading: status === 'loading', loadFailed: status === 'failed', retry };
}
