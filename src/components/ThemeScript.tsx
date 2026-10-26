import { themeInitialisationScript } from '@/lib/theme';

export default function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeInitialisationScript }} />;
}
