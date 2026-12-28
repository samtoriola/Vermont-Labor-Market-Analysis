'use client';

import { LC, TOTJ, SOW } from '@/lib/data';
import { fmt } from '@/lib/format';
import { Panel, Table, VHead, Defs } from '../ui';

/**
 * About orients: what this is, where the numbers come from, and how to use it,
 * in as few words as will do. Definitions and rules live on Methods, so nothing
 * here repeats them.
 */
export default function About() {
  return (
    <>
      <VHead title="About the Vermont Labor Market Overview">
        What this is, where the numbers come from, and how to use it
      </VHead>

      <Panel title="What this is">
        <p className="lede">
          A guide to Vermont&rsquo;s labor market for the Vermont State Colleges System, built by
          Strada Education Foundation. It covers <strong>{fmt(TOTJ)}</strong> jobs in{' '}
          <strong>{fmt(LC.allOcc.length)}</strong> occupations, what that work pays against a living
          wage, where employers are hiring, and how VSCS&rsquo;s{' '}
          <strong>{fmt(SOW.vscs.totalCompletions)}</strong> completions in 2024 line up with that demand.
        </p>
        <p className="lede">
          It reports what the data shows. It is not a forecast or a program recommendation.
        </p>
      </Panel>

      <Panel title="Where the numbers come from" cap="Methods has the full detail for every chart.">
        <Defs
          items={[
            ['Jobs, pay and openings', `Lightcast CoreLMI, ${LC.release}; BLS wage data for state comparisons`],
            ['Job postings', 'Lightcast and Strada autocoded job postings'],
            ['Cost of living', 'MIT Living Wage Calculator, 2025'],
            ['Graduates', 'IPEDS completions, 2024 (Community College of Vermont and Vermont State University)'],
            ['Areas and population', 'Vermont Department of Labor labor market areas; U.S. Census Bureau'],
            ['Time frame', `Jobs and pay are ${LC.jobsYear}; change is since 2021; projections run to 2030 (2034 for top jobs)`],
          ]}
        />
      </Panel>

      <Panel title="The tabs">
        <Table
          cols={['Tab', 'What it shows']}
          text={[1]}
          rows={[
            { cells: ['Overview', 'Every occupation group by size, and how much of its work pays below a living wage'] },
            { cells: ['Employment', 'Which occupations and industries employ Vermonters, and what each pays'] },
            { cells: ['Wage quality', 'How much work pays below a living wage, statewide and county by county'] },
            { cells: ['Demand & growth', 'Where openings, job postings and growth are concentrated'] },
            { cells: ['Pathways', 'What each credential level pays, and how much of its hiring pays a living wage'] },
            { cells: ['Opportunities', 'Occupations with the most openings, growth and pay, and the top jobs'] },
            { cells: ['VSCS alignment', 'What VSCS awards, against the openings that ask for those credentials'] },
            { cells: ['Regions', 'Jobs, pay, postings and graduates across 13 labor market areas'] },
            { cells: ['Report', 'A one-page summary or slide deck of the key takeaways, ready to share'] },
            { cells: ['Methods', 'Sources, definitions and the rules applied to the data'] },
          ]}
        />
      </Panel>

      <Panel title="Tips">
        <Defs
          items={[
            ['Pick a household first', 'The living-wage selector changes every pay comparison. The default is one adult, no children.'],
            ['Click to drill down', 'Bars and table rows open the occupations behind them.'],
            ['Hover for figures', 'Every bar and point shows its numbers on hover.'],
            ['Get the data', 'Show the figures under any chart opens its table, which you can sort, search and download.'],
            ['Share a chart', 'The PNG button saves a chart with its title and source.'],
          ]}
        />
      </Panel>
    </>
  );
}
