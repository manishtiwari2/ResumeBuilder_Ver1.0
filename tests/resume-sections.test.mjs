import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  normalizeCertifications,
  normalizeEducation,
  normalizeExperience,
  normalizeProjects,
  normalizeSkills,
} from "../src/lib/resume-sections.ts";

const education = {
  id: "e1",
  degree: "B.Tech",
  institution: "Example University",
  startYear: "2023",
  endYear: "2027",
};
const experience = {
  id: "x1",
  role: "Intern",
  company: "Example Inc",
  startDate: "May 2026",
  endDate: "July 2026",
  description: "Built an API\nWrote tests",
};
const project = {
  id: "p1",
  name: "Resume Builder",
  technologies: "Next.js",
  link: "https://example.com",
  description: "Builds resumes",
};
const certification = {
  id: "c1",
  name: "Cloud Basics",
  issuer: "Example Org",
  year: "2026",
  link: "https://example.com/cert",
};

describe("structured items", () => {
  it("keeps every field and id", () => {
    assert.deepEqual(normalizeEducation([education]), [education]);
    assert.deepEqual(normalizeExperience([experience]), [experience]);
    assert.deepEqual(normalizeProjects([project]), [project]);
    assert.deepEqual(normalizeCertifications([certification]), [certification]);
  });

  it("fills missing fields and turns numbers into text", () => {
    const [item] = normalizeEducation([{ degree: "B.Tech", endYear: 2027 }]);

    assert.ok(item.id);
    assert.deepEqual(item, {
      id: item.id,
      degree: "B.Tech",
      institution: "",
      startYear: "",
      endYear: "2027",
    });
  });
});

describe("legacy items", () => {
  for (const [label, item] of [
    ["string", "Old text"],
    ["description object", { description: "Old text" }],
    ["JSON string", '{"description":"Old text"}'],
  ]) {
    it(`reads a ${label}`, () => {
      assert.equal(normalizeEducation([item])[0].degree, "Old text");
      assert.equal(normalizeExperience([item])[0].description, "Old text");
      assert.equal(normalizeProjects([item])[0].description, "Old text");
      assert.equal(normalizeCertifications([item])[0].name, "Old text");
    });
  }

  it("keeps multi-line descriptions together", () => {
    const items = normalizeExperience([{ description: "Line 1\nLine 2" }]);

    assert.deepEqual(items.map((item) => item.description), ["Line 1\nLine 2"]);
  });

  it("splits multi-line education and certifications", () => {
    const degrees = normalizeEducation(["Degree A\nDegree B"]);
    const certifications = normalizeCertifications([
      { description: "Cert A\n\nCert B" },
    ]);

    assert.deepEqual(degrees.map((item) => item.degree), ["Degree A", "Degree B"]);
    assert.deepEqual(certifications.map((item) => item.name), ["Cert A", "Cert B"]);
  });

  it("reads structured and legacy items from the same list", () => {
    const items = normalizeProjects([project, "Old project"]);

    assert.equal(items.length, 2);
    assert.deepEqual(items[0], project);
    assert.equal(items[1].description, "Old project");
  });

  it("keeps text that only looks like JSON", () => {
    assert.equal(normalizeProjects(["[WIP] Chat app"])[0].description, "[WIP] Chat app");
  });
});

it("gives the same result when run again on its own output", () => {
  const items = normalizeExperience([experience, "Old job"]);

  assert.deepEqual(normalizeExperience(JSON.parse(JSON.stringify(items))), items);
});

it("ignores empty values", () => {
  for (const value of [null, undefined, "", [], ["", " ", null, {}]]) {
    assert.deepEqual(normalizeEducation(value), []);
    assert.deepEqual(normalizeExperience(value), []);
  }
});

it("reads skills from strings and objects", () => {
  assert.deepEqual(normalizeSkills(["React", { description: "Node.js" }, ""]), [
    "React",
    "Node.js",
  ]);
});
