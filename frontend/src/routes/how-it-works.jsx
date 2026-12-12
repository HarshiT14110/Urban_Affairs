import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/common/Button";
import citizenImage from "@/assets/citizen-reporting.jpg";
import repairImage from "@/assets/road-repair-workers.jpg";

// The five-stage grievance workflow. `steps` are the processes that happen inside each stage.
const STAGES = [
  {
    title: "Citizen Reporting",
    who: "Citizen",
    color: "bg-sage",
    summary:
      "A resident describes the problem, adds photographs and pins the exact location on a map.",
    steps: [
      [
        "Guided report",
        "Category, short title, description, photographs and a map pin are collected in one simple form.",
      ],
      [
        "Complaint validation",
        "Required details are checked before submission so incomplete or unclear reports can be fixed straight away.",
      ],
    ],
  },
  {
    title: "System Validation & Department Routing",
    who: "Automated",
    color: "bg-periwinkle",
    summary:
      "The platform processes every report automatically, before a person ever needs to touch it.",
    steps: [
      [
        "Grievance ID generation",
        "Each report receives a unique reference, such as UA-2026-MUM-00412, used to track it publicly.",
      ],
      [
        "Duplicate detection",
        "Reports of the same problem near the same location are linked, so one fix resolves them all.",
      ],
      [
        "Category & priority classification",
        "Issues are classified and given a priority, raised for risks such as exposed wiring or flooding.",
      ],
      [
        "Department routing",
        "The grievance is sent to the department and ward responsible for that category and location.",
      ],
    ],
  },
  {
    title: "Admin / Officer Review & Assignment",
    who: "Department officer",
    color: "bg-chartreuse",
    summary: "A department officer reviews the grievance, confirms the details and plans the work.",
    steps: [
      [
        "Officer review",
        "The officer confirms the category, priority and location, or corrects them.",
      ],
      [
        "Field worker assignment",
        "The grievance is assigned to a field worker or crew with a target completion time.",
      ],
      [
        "SLA monitoring & escalation",
        "Every stage has a time limit. Grievances that exceed it are escalated to a senior officer automatically.",
      ],
    ],
  },
  {
    title: "Field Worker Execution & Evidence Submission",
    who: "Field worker",
    color: "bg-rose",
    summary: "The crew on the ground carries out the work and records proof of what was done.",
    steps: [
      [
        "Status updates",
        "Field workers mark the grievance as in progress and add notes from the site.",
      ],
      [
        "Resolution evidence",
        "Before-and-after photographs and a short work note are uploaded when the job is complete.",
      ],
      [
        "Officer verification",
        "The officer checks the evidence before the grievance is marked as resolved.",
      ],
    ],
  },
  {
    title: "Citizen Verification & Grievance Closure",
    who: "Citizen",
    color: "bg-ivory",
    summary: "The person who reported the issue has the final word on whether it is really fixed.",
    steps: [
      [
        "Citizen confirmation",
        "The citizen reviews the evidence and confirms that the problem has been resolved.",
      ],
      [
        "Reopening unresolved grievances",
        "If the problem remains, the citizen can reopen the grievance and it returns to the officer.",
      ],
      [
        "Feedback & closure",
        "The citizen rates the resolution, and the grievance is closed and kept in the public record.",
      ],
    ],
  },
];

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How It Works — Urban Affairs" },
      {
        name: "description",
        content:
          "The five stages of an Urban Affairs grievance, from a citizen's report to verified closure.",
      },
      { property: "og:title", content: "How It Works — Urban Affairs" },
      {
        property: "og:description",
        content: "From a citizen's report to verified closure, in five stages.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  return (
    <>
      <PageHeader
        label="The process"
        title={
          <>
            Five stages, <em className="font-normal">one clear record.</em>
          </>
        }
        intro="Every grievance follows the same path, so residents, officers and field workers always know what happens next and who is responsible."
      >
        <figure className="grid gap-6 pb-16 md:grid-cols-2">
          <img
            src={citizenImage}
            alt="A resident photographs a broken streetlight"
            width={1200}
            height={1408}
            className="aspect-[3/2] w-full object-cover"
          />
          <img
            src={repairImage}
            alt="A road crew repairs a reported pothole"
            width={1200}
            height={912}
            className="aspect-[3/2] w-full object-cover"
          />
          <figcaption className="caption md:col-span-2">
            <em className="font-serif text-charcoal">Start and finish.</em> A report filed on a
            phone in Bengaluru, and a crew closing a pothole on the ground.
          </figcaption>
        </figure>
      </PageHeader>

      <section className="bg-charcoal py-20 text-ivory lg:py-28">
        <Container>
          <ol className="relative">
            {/* The connecting line runs behind the stage numbers */}
            <span
              className="absolute bottom-0 left-6 top-0 w-px bg-ivory/25 md:left-8"
              aria-hidden="true"
            />
            {STAGES.map((stage, index) => (
              <li
                key={stage.title}
                className="relative grid gap-6 pb-20 pl-16 last:pb-0 md:grid-cols-[1fr_1.3fr] md:gap-16 md:pl-24"
              >
                <span className="absolute left-0 top-0 flex h-12 w-12 items-center justify-center bg-charcoal font-serif text-2xl ring-1 ring-ivory/40 md:h-16 md:w-16 md:text-3xl">
                  {index + 1}
                </span>
                <div>
                  <p className="eyebrow flex items-center gap-2 text-ivory/70">
                    <span className={`h-2.5 w-2.5 rotate-45 ${stage.color}`} /> Stage {index + 1} ·{" "}
                    {stage.who}
                  </p>
                  <h2 className="mt-3 text-3xl sm:text-4xl">{stage.title}</h2>
                  <p className="mt-4 text-lg text-ivory/80">{stage.summary}</p>
                </div>
                <dl className="divide-y divide-ivory/15 border-y border-ivory/25">
                  {stage.steps.map(([name, text]) => (
                    <div key={name} className="py-5">
                      <dt className="font-serif text-xl">{name}</dt>
                      <dd className="mt-1 text-ivory/75">{text}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container className="py-20 text-center lg:py-28">
        <h2 className="mx-auto max-w-2xl text-4xl sm:text-5xl">See the process in action.</h2>
        <p className="mx-auto mt-4 max-w-lg text-lg text-charcoal/75">
          Browse real-world style grievances and follow each one through its timeline.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button to="/explore-issues">Explore Issues</Button>
          <Button to="/report" variant="secondary">
            Report an Issue
          </Button>
        </div>
      </Container>
    </>
  );
}
