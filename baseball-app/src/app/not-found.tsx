import { NotFoundPanel } from "@/components/shared/NotFoundPanel";

export default function RootNotFound() {
  return (
    <div className="px-4 py-6">
      <NotFoundPanel homeHref="/" homeLabel="Go home" />
    </div>
  );
}
