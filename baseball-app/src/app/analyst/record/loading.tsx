import { PageSkeleton } from "@/components/shared/PageSkeleton";

export default function RecordLoading() {
  return <PageSkeleton label="Loading game" blocks={5} />;
}
