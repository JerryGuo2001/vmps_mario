// Shared presentation and trial recording for the PDF questionnaires.
// Survey files supply the original item order, response codes and scoring keys.
(function () {
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function question(name, number, text, choices) {
    const group = element('fieldset', 'rating-question');
    group.append(element('legend', '', `${number}. ${text}`));
    const options = element('div', 'rating-options');
    for (const [value, label] of choices) {
      const option = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = name;
      input.value = value;
      input.required = true;
      option.append(input, element('span', '', label));
      options.append(option);
    }
    group.append(options);
    return group;
  }

  // Each form stays intact on Back, including partially completed answers.
  window.createRatingSurvey = function ({ key, title, instructions, pages, choices, reverseItems = [], score }) {
    const codes = choices.map(([code]) => code);
    const min = Math.min(...codes);
    const max = Math.max(...codes);

    return function startSurvey(onComplete) {
      const overlayId = key + 'SurveyOverlay';
      if (document.getElementById(overlayId)) return;
      const startTime = performance.now();
      const pageTimes = pages.map(() => 0);
      const overlay = element('div', 'rating-survey');
      overlay.id = overlayId;
      const card = element('section', 'rating-card');
      const header = element('header');
      const heading = element('h2', '', 'Additional Survey');
      heading.tabIndex = -1;
      const progress = element('span');
      header.append(heading, progress);
      card.append(header, element('div', 'rating-title', title));
      overlay.append(card);

      let current = 0;
      let pageStart = startTime;
      let itemCount = 0;
      const forms = pages.map((page, index) => {
        const form = element('form');
        form.autocomplete = 'off';
        form.hidden = true;
        if (page.title) form.append(element('h3', '', page.title));
        for (const paragraph of instructions) form.append(element('p', '', paragraph));
        if (page.addExamples) page.addExamples(form);

        for (const text of page.items) {
          itemCount++;
          form.append(question(`${key}_item_${itemCount}`, itemCount, text, choices));
        }

        const nav = element('footer');
        if (index > 0) {
          const back = element('button', 'rating-back', 'Back');
          back.type = 'button';
          back.addEventListener('click', () => showPage(index - 1));
          nav.append(back);
        }
        const next = element('button', '', index === pages.length - 1 ? 'Finish' : 'Next');
        next.type = 'submit';
        nav.append(next);
        form.append(nav);
        form.addEventListener('submit', event => {
          event.preventDefault();
          if (form.hidden || !overlay.isConnected || window.sessionForceEnded || !form.reportValidity()) return;
          if (index < pages.length - 1) showPage(index + 1);
          else finishSurvey();
        });
        card.append(form);
        return form;
      });

      function recordTime() {
        const now = performance.now();
        pageTimes[current] += Math.round(now - pageStart);
        pageStart = now;
      }

      function showPage(index) {
        recordTime();
        forms[current].hidden = true;
        current = index;
        forms[index].hidden = false;
        progress.textContent = `Page ${index + 1} of ${pages.length}`;
        overlay.scrollTop = 0;
        heading.focus({ preventScroll: true });
      }

      function finishSurvey() {
        recordTime();
        const elapsed = Math.round(pageStart - startTime);
        const summary = {
          [key + '_total_items']: itemCount,
          [key + '_scale_min']: min,
          [key + '_scale_max']: max,
          [key + '_reverse_items']: reverseItems.join('|'),
          [key + '_page_rt_ms_json']: JSON.stringify(pageTimes),
          [key + '_survey_rt_total']: elapsed
        };
        const answers = Object.fromEntries(forms.flatMap(form => [...new FormData(form)]));
        for (const input of card.querySelectorAll('input[type="text"]')) {
          summary[input.name] = input.value.trim();
        }
        const scored = {};
        for (let number = 1; number <= itemCount; number++) {
          const name = `${key}_item_${number}`;
          const raw = Number(answers[name]);
          const reverse = reverseItems.includes(number);
          scored[number] = reverse ? min + max - raw : raw;
          summary[name + '_raw'] = raw;
          summary[name + '_scored'] = scored[number];
          summary[name + '_reverse'] = Number(reverse);
        }
        const sum = items => items.reduce((total, n) => total + scored[n], 0);
        Object.assign(summary, score(sum));
        participantData[key] = summary;
        participantData.trials.push({
          id: participantData.id,
          trial_index: participantData.trials.length + 1,
          trial_type: key + '_survey',
          survey_name: key,
          rt: elapsed,
          time_elapsed: Math.round(pageStart - (participantData.startTime ?? startTime)),
          ...summary
        });

        overlay.remove();
        document.documentElement.style.overflow = previousOverflow;
        if (typeof onComplete === 'function') onComplete(summary);
      }

      const previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.body.append(overlay);
      showPage(0);
    };
  };
})();
