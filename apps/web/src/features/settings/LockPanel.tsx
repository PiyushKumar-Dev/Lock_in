import { LockShelf } from '../../components/lock/LockShelf';
import { Card } from './Card';

/** Choosing your lock, which is also the colour of the app. */
export function LockPanel() {
  return (
    <Card title="Your lock" intro="It colours the app, and it is what friends see next to your name.">
      <LockShelf />
    </Card>
  );
}
