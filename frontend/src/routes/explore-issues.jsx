import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/common/Button";
export const Route = createFileRoute("/explore-issues")({
  head: () => ({
    meta: [{ title: "Explore Issues — Urban Affairs" }, { name: "robots", content: "noindex" }],
  }),
  component: PublicIssues,
});
function PublicIssues() {
  return (
    <>
      <PageHeader
        label="Public issues"
        title="Explore Issues"
        intro="Public grievance browsing is currently unavailable."
      />
      <Container className="pb-24">
        <div className="border-t border-border py-10">
          <p className="mb-6 text-muted-foreground">
            No public grievance records are available to display. Sign in to view your own reports
            securely.
          </p>
          <Button to="/citizen/grievances">My grievances</Button>
        </div>
      </Container>
    </>
  );
}
