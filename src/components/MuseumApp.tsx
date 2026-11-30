import { useState } from 'react';
import { HallSimulator } from './HallSimulator';
import { ImacG4Simulator } from './ImacG4Simulator';
import { ImacSimulator } from './ImacSimulator';
import { MacSimulator } from './MacSimulator';
import { SelectedMachine } from './MainMenu';
import { Win95Simulator } from './Win95Simulator';

function getInitialRoute(): { machine: SelectedMachine | null; autostart: boolean } {
  if (typeof window === 'undefined') return { machine: null, autostart: false };
  const params = new URLSearchParams(window.location.search);
  const m = params.get('machine');
  const autostart = params.get('autostart') === '1';
  if (m === 'mac') return { machine: 'mac', autostart };
  if (m === 'win95') return { machine: 'win95', autostart };
  if (m === 'imac') return { machine: 'imac', autostart };
  if (m === 'imacg4') return { machine: 'imacg4', autostart };
  return { machine: null, autostart };
}

export default function MuseumApp() {
  const initial = getInitialRoute();
  const [selectedMachine, setSelectedMachine] = useState<SelectedMachine | null>(initial.machine);
  const [autostart] = useState<boolean>(initial.autostart);

  if (selectedMachine === 'mac') {
    return (
      <MacSimulator
        autostart={autostart}
        onBackToMenu={() => setSelectedMachine(null)}
      />
    );
  }

  if (selectedMachine === 'win95') {
    return (
      <Win95Simulator
        autostart={autostart}
        onBackToMenu={() => setSelectedMachine(null)}
      />
    );
  }

  if (selectedMachine === 'imac') {
    return (
      <ImacSimulator
        autostart={autostart}
        onBackToMenu={() => setSelectedMachine(null)}
      />
    );
  }

  if (selectedMachine === 'imacg4') {
    return (
      <ImacG4Simulator
        autostart={autostart}
        onBackToMenu={() => setSelectedMachine(null)}
      />
    );
  }

  return <HallSimulator autostart={autostart} />;
}
