// App Two — live clock widget.
// Updates every second via setInterval; cleans up on unmount.
import React, { useEffect, useState } from 'react';

function tickTime(d: Date): string {
  return d.toLocaleTimeString();
}

export default function App() {
  const [time, setTime] = useState<string>(tickTime(new Date()));

  useEffect(() => {
    const id = setInterval(() => {
      setTime(tickTime(new Date()));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ padding: '1rem', border: '1px solid #ccc', borderRadius: 4 }}>
      <strong>App Two</strong>
      <p style={{ fontSize: '1.5rem', margin: '0.5rem 0 0' }}>{time}</p>
    </div>
  );
}
