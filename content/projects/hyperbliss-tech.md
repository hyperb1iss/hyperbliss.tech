---
category: 'web'
title: 'hyperbliss.tech: The Site You Are Reading'
date: '2024-09-25'
tags: ['Next.js', 'TypeScript', 'React', 'Panda CSS', 'Canvas', 'Creative Coding']
description: 'The source for this site: product pages, essays, and lab experiments from Markdown, a reactive particle header, and a terminal console you can browse it all from.'
github: 'https://github.com/hyperb1iss/hyperbliss.tech'
---

This site is the home of Hyperbliss Technologies, and its source is open like everything else we make. Product pages make room for the ideas behind the repositories, the essays follow the technical details, and a few interactive corners invite you to stay and play.

The implementation combines Next.js and React with Panda CSS and Framer Motion. Markdown files hold the writing, keeping articles and project stories close to the code while giving them a consistent reading experience.

## A world drawn in particles

CyberScape gives the header its moving backdrop. Small lights drift across a Canvas 2D surface and link to their neighbors in a mesh whose lines never cross. Pulses of light run along those links. Wireframe solids wander through the field and bounce off each other. When a pulse reaches one, it lights up and reshapes itself into the next one along a continuous path from tetrahedron to dodecahedron. Lights lean toward your pointer, and a click sends a wave through the whole band.

Under the animation, the simulation runs on real time instead of frames, so it moves the same way on any display. It slows down when nobody is interacting, keeps clear space around the logo and navigation, and lowers its own resolution if a device can't keep up. Visitors who ask their system for reduced motion get a single still frame.

## More than one way to explore

The site also includes a terminal interface for browsing its content. A generated filesystem maps writing and projects into a form you can navigate with commands, giving visitors who live in a shell a familiar way into the same material.

The conventional pages remain the center of the experience, with a shared content system supplying project listings, articles, and the terminal's view of the site. Keeping those routes connected means the console explores the real site instead of presenting a separate demo world.

The [hyperbliss.tech repository](https://github.com/hyperb1iss/hyperbliss.tech) contains the site, content pipeline, and CyberScape implementation.
