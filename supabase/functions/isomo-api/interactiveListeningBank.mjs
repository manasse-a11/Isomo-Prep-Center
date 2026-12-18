// Kept on the server; the learner API sends only public scenario metadata.
export const scenarios = [
  {
    "id": "accessible-fair",
    "title": "Making the club fair accessible",
    "context": "Two university organisers review arrangements for an afternoon club fair.",
    "level": "B2",
    "speakers": [
      "Maya",
      "Theo"
    ],
    "objectives": [
      "Identify the reason for a change",
      "Track how a proposed plan is revised"
    ],
    "segments": [
      {
        "id": "accessible-fair-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The lift near the student centre is going to be serviced on Friday. That means anyone arriving from the lower gate would have to take the stairs to reach the fair."
          },
          {
            "speaker": 1,
            "text": "We could move to the sports hall, but the teams there need the floor until three. Our first guests are arriving at one."
          }
        ]
      },
      {
        "id": "accessible-fair-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "What about the library courtyard? It has a level entrance and room for most tables."
          },
          {
            "speaker": 1,
            "text": "It works if we use the covered corridor for the first few tables. The forecast might put people off if they see an exposed entrance."
          }
        ]
      },
      {
        "id": "accessible-fair-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "Let's reserve the courtyard and mark the level route from both gates. I'll update the map before the student bulletin goes out."
          },
          {
            "speaker": 1,
            "text": "I'll tell the clubs this afternoon. The tables for check-in and accessibility questions should go in the covered corridor."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "What prompted the conversation?",
        "options": [
          "The fair is expected to attract too few clubs.",
          "The sports hall has reduced its capacity.",
          "A lift will be unavailable during the fair.",
          "The lower gate will close for the whole day."
        ],
        "answer": 2,
        "explanation": "Lift servicing would leave stairs as the route up from the lower gate."
      },
      {
        "id": "q2",
        "prompt": "Why did they reject the sports hall?",
        "options": [
          "It was booked past the fair’s opening time.",
          "It was too far from both gates.",
          "It lacked space for the tables.",
          "The level entrance was closed."
        ],
        "answer": 0,
        "explanation": "Sports teams need the floor until three, but guests arrive at one."
      },
      {
        "id": "q3",
        "prompt": "What role will the covered corridor play?",
        "options": [
          "It will store reserve tables through the afternoon.",
          "It will serve as a route to the lower gate.",
          "It will house the check-in and accessibility tables.",
          "It will be used for demonstrations that need power."
        ],
        "answer": 2,
        "explanation": "Theo identifies those two tables as the ones to put under cover."
      },
      {
        "id": "q4",
        "prompt": "What will Maya do before the bulletin is sent?",
        "options": [
          "Prepare an indoor backup venue.",
          "Revise the map to show level access.",
          "Ask teams to leave the hall early.",
          "Notify the clubs of changes to the tables."
        ],
        "answer": 1,
        "explanation": "Maya takes responsibility for updating the map before publication."
      }
    ],
    "summaryPoints": [
      "Lift servicing made the original location inaccessible from one gate.",
      "The sports hall was booked too late and the group picked the level courtyard.",
      "They will shelter key tables, mark an accessible route, update the map and notify clubs."
    ]
  },
  {
    "id": "river-sampling",
    "title": "Revising a research plan",
    "context": "A research student and an adviser discuss field measurements after a storm.",
    "level": "C1",
    "speakers": [
      "Leila",
      "Owen"
    ],
    "objectives": [
      "Recognise a limitation in evidence",
      "Distinguish a pilot from the main study"
    ],
    "segments": [
      {
        "id": "river-sampling-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The readings near the bridge rose sharply after the storm. I was about to compare them with the readings we collected upstream last month."
          },
          {
            "speaker": 1,
            "text": "Before comparing locations, check whether the sampling times are comparable. A storm changes the flow as well as the concentration."
          }
        ]
      },
      {
        "id": "river-sampling-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "So the difference might come from when we sampled. We can return to both sites on Tuesday, but it would be just one visit."
          },
          {
            "speaker": 1,
            "text": "What if you sampled both sites on Tuesday and again after the next substantial rainfall? We could compare across sites at the same point in each round."
          }
        ]
      },
      {
        "id": "river-sampling-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll label last month's measurements as pilot observations. Then I'll use Tuesday's visit to establish the dry-weather comparison, provided it hasn't rained overnight."
          },
          {
            "speaker": 1,
            "text": "Good. Record rainfall and water level on both visits. If Tuesday is wet, switch the order and take the dry samples later."
          }
        ]
      },
      {
        "id": "river-sampling-4",
        "title": "Confirming the details",
        "turns": [
          {
            "speaker": 0,
            "text": "Should I collect the downstream samples first each time? It is easier to park there if I arrive before the morning deliveries."
          },
          {
            "speaker": 1,
            "text": "Alternate which site you visit first. If the flow keeps changing during a round, we do not want the same site always measured later."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "What makes the original readings hard to compare?",
        "options": [
          "The two sites used different instruments.",
          "The student has misplaced the upstream readings.",
          "The sampling conditions differed between locations.",
          "The bridge site is closer to a weather station."
        ],
        "answer": 2,
        "explanation": "The sites were sampled at different times, with a storm changing concentration and flow."
      },
      {
        "id": "q2",
        "prompt": "How will the revised sampling reduce the problem?",
        "options": [
          "Measure only the bridge site after rain.",
          "Visit both sites during each sampling round.",
          "Wait for the same water level at both sites.",
          "Combine all readings from each site before comparing."
        ],
        "answer": 1,
        "explanation": "Both sites are measured under each condition, making comparisons better matched."
      },
      {
        "id": "q3",
        "prompt": "How will the earlier data be presented?",
        "options": [
          "As a failed calibration.",
          "As the final dry-weather comparison.",
          "As pilot observations.",
          "As independent evidence from a control river."
        ],
        "answer": 2,
        "explanation": "Leila explicitly labels the older measurements as pilot observations."
      },
      {
        "id": "q4",
        "prompt": "What will they do if it rains before Tuesday?",
        "options": [
          "Take all measurements upstream first.",
          "Sample wet conditions first and dry conditions later.",
          "Cancel the project.",
          "Use last month’s figures as new dry readings."
        ],
        "answer": 1,
        "explanation": "Owen proposes reversing the order if Tuesday turns out wet."
      },
      {
        "id": "q5",
        "prompt": "Why should Leila alternate which site she samples first?",
        "options": [
          "So parking restrictions will be identical every visit.",
          "So change within a round does not always affect the same site’s reading.",
          "So she can avoid recording how long a round takes.",
          "So she can measure the two sites under different conditions."
        ],
        "answer": 1,
        "explanation": "Flow may keep changing within a sampling round. Alternating the order prevents one site from always being sampled later."
      }
    ],
    "summaryPoints": [
      "The storm and differing sampling times confound the original comparison.",
      "Both sites will be sampled in dry and wet conditions with rainfall and water level recorded.",
      "Old data become pilot observations, and the sampling order depends on the weather.",
      "Alternate the order of site visits to avoid always measuring the same site later in a changing round."
    ]
  },
  {
    "id": "equipment-loan",
    "title": "Borrowing a portable recorder",
    "context": "A student asks about borrowing equipment for a weekend assignment.",
    "level": "B1",
    "speakers": [
      "Ari",
      "Sam"
    ],
    "objectives": [
      "Follow service rules",
      "Identify the final pickup and return arrangements"
    ],
    "segments": [
      {
        "id": "equipment-loan-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "I need a portable recorder for an interview on Saturday. I reserved one online, but the confirmation says my booking starts on Monday."
          },
          {
            "speaker": 1,
            "text": "Monday is the first slot for the larger kit. Is the interview outdoors? The compact recorder might cover what you need if you can sit somewhere quiet."
          }
        ]
      },
      {
        "id": "equipment-loan-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "We're meeting in a small studio. I can bring my own headphones to check the levels. Is the compact recorder free on Friday afternoon?"
          },
          {
            "speaker": 1,
            "text": "It's free, but Friday loans for the weekend must be collected by three. We close at four and need time to check the batteries before you leave."
          }
        ]
      },
      {
        "id": "equipment-loan-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll come at half past two. Can I put it in the book return slot on Sunday night?"
          },
          {
            "speaker": 1,
            "text": "Please bring it here on Monday before noon. The slot can damage the recorder. I'll cancel your original booking so the larger kit is free for someone else."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "Why is the compact recorder suitable?",
        "options": [
          "The student will need to record several outdoor speakers.",
          "The interview will take place in a small studio.",
          "The larger kit has run out of batteries.",
          "The visit is short enough for a phone recording."
        ],
        "answer": 1,
        "explanation": "The quiet studio makes the smaller recorder practical."
      },
      {
        "id": "q2",
        "prompt": "What makes the Friday pickup earlier than closing time?",
        "options": [
          "Another student has booked the recorder at four.",
          "Staff need time to check the batteries.",
          "The student must attend an equipment class.",
          "The equipment desk moves at three."
        ],
        "answer": 1,
        "explanation": "Sam says the staff need time for a battery check."
      },
      {
        "id": "q3",
        "prompt": "How should Ari return the recorder?",
        "options": [
          "At the desk before noon on Monday.",
          "In the slot before the Monday desk opens.",
          "At the desk on Friday after closing.",
          "In the slot late on Sunday."
        ],
        "answer": 0,
        "explanation": "The return slot could damage the recorder, so it must be returned at the desk."
      },
      {
        "id": "q4",
        "prompt": "What will Sam do about the first booking?",
        "options": [
          "Extend it until Tuesday.",
          "Cancel it to free the larger kit.",
          "Keep it as a backup for the interview.",
          "Swap it with a Saturday morning booking."
        ],
        "answer": 1,
        "explanation": "Sam will cancel the unused booking so someone else can book the larger kit."
      }
    ],
    "summaryPoints": [
      "The booked large kit was unavailable until Monday for a Saturday interview.",
      "A compact recorder is suitable for the studio and will be picked up Friday at half past two.",
      "Ari must return it to the desk before noon Monday, and the original booking will be cancelled."
    ]
  },
  {
    "id": "handover",
    "title": "Handling a late delivery",
    "context": "Two colleagues plan what to tell customers after a supplier changes a delivery date.",
    "level": "B2",
    "speakers": [
      "Nora",
      "Eli"
    ],
    "objectives": [
      "Differentiate a short-term fix from a lasting change",
      "Identify what was promised and what remains conditional"
    ],
    "segments": [
      {
        "id": "handover-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The parts supplier says Thursday instead of Tuesday. If we wait for the full shipment, we'll miss the repair slots we've already confirmed."
          },
          {
            "speaker": 1,
            "text": "We have enough spare parts for three repairs. How many customers need their equipment back before Thursday?"
          }
        ]
      },
      {
        "id": "handover-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "Two are collecting on Wednesday. The third repair can wait, although that customer has already postponed work once."
          },
          {
            "speaker": 1,
            "text": "Let's use the spare stock for the two Wednesday jobs and put one part aside in case a repair needs a second. We can offer the third customer a loan unit for the extra day."
          }
        ]
      },
      {
        "id": "handover-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll call the third customer today and explain the loan. Should we promise Thursday for their own unit?"
          },
          {
            "speaker": 1,
            "text": "Say we'll give an update Thursday morning after the arrival is confirmed. Next week I'll review whether the stock reorder point is high enough for these jobs."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "Why can they still fulfil the Wednesday collections?",
        "options": [
          "Another supplier can deliver on Tuesday.",
          "The customers agreed to use loan units.",
          "The repairs need no replacement parts.",
          "They have a small reserve of spare parts."
        ],
        "answer": 3,
        "explanation": "Two confirmed jobs can use parts already in stock."
      },
      {
        "id": "q2",
        "prompt": "Why keep one part in reserve?",
        "options": [
          "It is intended for a training session.",
          "A repair might require an additional part.",
          "The new shipment cannot match the part.",
          "The supplier asked them to hold a sample."
        ],
        "answer": 1,
        "explanation": "Eli keeps one part available in case a job requires a second."
      },
      {
        "id": "q3",
        "prompt": "What will the third customer be offered?",
        "options": [
          "A guaranteed Thursday collection.",
          "The last spare part to fit at home.",
          "A credit with a different repair service.",
          "A loan unit while their repair is delayed."
        ],
        "answer": 3,
        "explanation": "They plan to offer a temporary loan unit."
      },
      {
        "id": "q4",
        "prompt": "What can the customer expect on Thursday morning?",
        "options": [
          "An update once delivery has been confirmed.",
          "A promise that the repair is finished.",
          "The order will be dispatched.",
          "The stock review will be published."
        ],
        "answer": 0,
        "explanation": "They deliberately promise an update instead of a finish time."
      }
    ],
    "summaryPoints": [
      "A delayed shipment threatens confirmed repair dates.",
      "Spare stock covers two Wednesday jobs while one part stays in reserve.",
      "The third customer gets a loan offer and a confirmed update, and Eli will review reorder levels."
    ]
  },
  {
    "id": "shared-meal",
    "title": "Changing plans for dinner",
    "context": "Two friends adjust plans for a group meal when the original venue becomes unavailable.",
    "level": "B1",
    "speakers": [
      "June",
      "Miles"
    ],
    "objectives": [
      "Follow changes to a social plan",
      "Identify who agreed to each task"
    ],
    "segments": [
      {
        "id": "shared-meal-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The café called. Their kitchen closes early this evening, so they can't serve our group at seven."
          },
          {
            "speaker": 1,
            "text": "The new place on Market Street is open late. I think several people would rather stay near the station, though."
          }
        ]
      },
      {
        "id": "shared-meal-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "What if we eat at my apartment? There's a shop next door, and I can borrow our neighbour's chairs. We would have to keep the food simple."
          },
          {
            "speaker": 1,
            "text": "That works if we share the shopping. I'll pick up the vegetables, but somebody should check whether everyone can eat the same main dish."
          }
        ]
      },
      {
        "id": "shared-meal-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll message the group about food requirements and keep seven as the start time. My building entrance is around the corner from the shop."
          },
          {
            "speaker": 1,
            "text": "I'll buy ingredients after you hear back. Let's tell people to bring a drink if they want something besides water."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "Why must they change the original plan?",
        "options": [
          "The café cannot serve them at seven.",
          "The café has changed its menu.",
          "The group has become too large for the café.",
          "The station has closed for the evening."
        ],
        "answer": 0,
        "explanation": "The kitchen is closing early and cannot serve the group at seven."
      },
      {
        "id": "q2",
        "prompt": "Why does June suggest her apartment?",
        "options": [
          "It is on Market Street.",
          "It is already reserved for the group.",
          "Her neighbour will cook for everyone.",
          "It can be set up using nearby shopping and borrowed chairs."
        ],
        "answer": 3,
        "explanation": "June can use the nearby shop and borrow enough chairs."
      },
      {
        "id": "q3",
        "prompt": "What must happen before Miles shops?",
        "options": [
          "The group votes on a new starting time.",
          "Miles arranges a second shopping trip.",
          "June finds a restaurant near the station.",
          "June checks what everyone can eat."
        ],
        "answer": 3,
        "explanation": "They agree to check dietary needs before choosing ingredients."
      },
      {
        "id": "q4",
        "prompt": "Which detail from the original arrangement stays the same?",
        "options": [
          "The planned menu.",
          "The meeting point.",
          "The start time.",
          "The drinks provided."
        ],
        "answer": 2,
        "explanation": "June keeps the seven o'clock start."
      }
    ],
    "summaryPoints": [
      "The café kitchen closes too early for seven.",
      "They switch to June’s apartment, with borrowed chairs and simple food.",
      "June checks dietary needs, Miles shops afterwards, and seven remains the start time."
    ]
  },
  {
    "id": "missed-connection",
    "title": "Rearranging an overnight journey",
    "context": "A passenger consults a travel desk after missing a connection.",
    "level": "B2",
    "speakers": [
      "Imani",
      "Pavel"
    ],
    "objectives": [
      "Interpret travel conditions",
      "Identify the trade-off behind the chosen option"
    ],
    "segments": [
      {
        "id": "missed-connection-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "Our train was held outside the station and I missed the last connection to North Point. I have a room booked there tonight."
          },
          {
            "speaker": 1,
            "text": "Your ticket covers a replacement seat tomorrow. The overnight coach does go there, but it stops across town rather than at the main station."
          }
        ]
      },
      {
        "id": "missed-connection-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "I could take the coach if the guesthouse will still let me in. Their desk closes at midnight."
          },
          {
            "speaker": 1,
            "text": "The coach arrives at eleven forty if it's on time. There's no guarantee you'd reach the guesthouse before midnight. A morning train gets in at eight twenty and stops near it."
          }
        ]
      },
      {
        "id": "missed-connection-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll take the morning train. Could the guesthouse hold the room for tomorrow night instead? I can ask them while you rebook the ticket."
          },
          {
            "speaker": 1,
            "text": "Yes. Ask before you cancel tonight's reservation, because the cancellation charge depends on whether they can transfer it."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "What caused the passenger to seek help?",
        "options": [
          "The morning service was overbooked.",
          "The coach station changed its departure time.",
          "A delayed train led to a missed connection.",
          "The guesthouse cancelled the reservation."
        ],
        "answer": 2,
        "explanation": "The first train was held and arrived too late for the last onward train."
      },
      {
        "id": "q2",
        "prompt": "What makes the overnight coach risky?",
        "options": [
          "The guesthouse is too far from North Point.",
          "The existing ticket cannot be changed.",
          "There may not be enough time to reach the guesthouse before reception closes.",
          "The coach arrives after the first morning train."
        ],
        "answer": 2,
        "explanation": "The coach arrives at eleven forty across town, leaving little time before midnight."
      },
      {
        "id": "q3",
        "prompt": "Which option does Imani choose?",
        "options": [
          "The morning replacement train.",
          "A train via a different town tonight.",
          "A coach ticket with a flexible return.",
          "A later overnight coach."
        ],
        "answer": 0,
        "explanation": "Imani decides on the morning train."
      },
      {
        "id": "q4",
        "prompt": "What does Pavel say about the room?",
        "options": [
          "Pay the cancellation charge before asking about other dates.",
          "Wait until the morning to contact reception.",
          "Ask the railway to buy a different room.",
          "Ask about transferring the reservation before cancelling."
        ],
        "answer": 3,
        "explanation": "The possibility of a transfer affects whether there is a charge."
      }
    ],
    "summaryPoints": [
      "A delay caused a missed connection and threatens use of the booked room.",
      "The coach arrives too close to reception closing and stops across town.",
      "Imani takes the morning train and will ask the guesthouse to transfer the reservation before cancelling."
    ]
  },
  {
    "id": "tool-library",
    "title": "Running a neighbourhood tool library",
    "context": "Two volunteers are planning a trial for a shared tool library.",
    "level": "C1",
    "speakers": [
      "Cleo",
      "Ben"
    ],
    "objectives": [
      "Distinguish causes of two design choices",
      "Follow how a trial will be evaluated"
    ],
    "segments": [
      {
        "id": "tool-library-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The survey suggests demand for drills and gardening tools, but quite a few people only listed weekday mornings. A Saturday-only service could leave them out."
          },
          {
            "speaker": 1,
            "text": "We could open twice a week, but there aren't enough trained volunteers for two full shifts. We need a simpler way to handle returns."
          }
        ]
      },
      {
        "id": "tool-library-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "The community hall could take returns in a labelled locker on Wednesday morning. A trained volunteer could inspect them before Saturday lending."
          },
          {
            "speaker": 1,
            "text": "That would help people who borrow, but weekday residents still couldn't pick anything up. Let's make Wednesday pickup by reservation for a short window and have the hall staff hand over checked tools."
          }
        ]
      },
      {
        "id": "tool-library-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "We'll trial it for a month with drills and garden tools only. I'll record missed collections separately from demand because a late cancellation isn't the same as lack of interest."
          },
          {
            "speaker": 1,
            "text": "I'll ask volunteers to log inspection time too. If the pickup arrangement works but checking takes too long, we can reduce the range before extending the hours."
          }
        ]
      },
      {
        "id": "tool-library-4",
        "title": "Confirming the details",
        "turns": [
          {
            "speaker": 0,
            "text": "One more detail. If both Wednesday and Saturday are full, should we approve extra reservations for the following week?"
          },
          {
            "speaker": 1,
            "text": "Ask people to join a waitlist instead. If we record which tool they wanted, we can see what demand we could not meet without promising inventory we do not have."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "Why is opening only on Saturday a concern?",
        "options": [
          "Some respondents are available only on weekday mornings.",
          "The hall has music rehearsals every Saturday.",
          "The survey was conducted only on weekdays.",
          "Most of the tools require outdoor storage."
        ],
        "answer": 0,
        "explanation": "Several survey participants specified weekday mornings."
      },
      {
        "id": "q2",
        "prompt": "Why did Ben add reserved Wednesday pickup?",
        "options": [
          "To make all loans exactly three days long.",
          "To allow people unavailable on Saturday to borrow tools.",
          "To keep hall staff out of the handover process.",
          "To avoid having to inspect tools before lending them."
        ],
        "answer": 1,
        "explanation": "A return locker alone would not let weekday users collect anything."
      },
      {
        "id": "q3",
        "prompt": "Why log missed collections separately?",
        "options": [
          "People who miss collections will be excluded from the survey.",
          "A missed collection can indicate a cancellation despite initial demand.",
          "Missed collections only involve tools that need inspection.",
          "A larger number would automatically justify longer hours."
        ],
        "answer": 1,
        "explanation": "Cleo wants to distinguish demand from failure to collect a reservation."
      },
      {
        "id": "q4",
        "prompt": "What could happen if checking takes too long?",
        "options": [
          "The trial would be extended to two months.",
          "The hall staff would inspect all unfamiliar tools.",
          "They might offer fewer types before extending the hours.",
          "They would remove Wednesday pickup entirely."
        ],
        "answer": 2,
        "explanation": "Ben suggests reducing the range if inspections are the bottleneck."
      },
      {
        "id": "q5",
        "prompt": "What should happen when all collection slots are full?",
        "options": [
          "Pause new requests until the trial has ended.",
          "Use a waitlist with the requested tool recorded.",
          "Open an additional shift automatically.",
          "Offer extra reservations for inventory still out on loan."
        ],
        "answer": 1,
        "explanation": "Ben suggests a waitlist to capture unmet demand without promising a tool."
      }
    ],
    "summaryPoints": [
      "A Saturday-only trial excludes weekday residents, but volunteer capacity is limited.",
      "A Wednesday locker and reserved pickup will supplement Saturday lending.",
      "The trial will track missed pickups and inspection time before deciding whether to narrow the range or extend access.",
      "A waitlist will record unmet demand without making promises about stock."
    ]
  },
  {
    "id": "service-notice",
    "title": "Updating a public service notice",
    "context": "Two public-service staff review a notice about a temporary water shutdown.",
    "level": "C1",
    "speakers": [
      "Ada",
      "Rafi"
    ],
    "objectives": [
      "Interpret uncertainty in a public announcement",
      "Identify which audience needs a targeted message"
    ],
    "segments": [
      {
        "id": "service-notice-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The engineering team has confirmed that water will be off in the eastern zone on Tuesday morning. We have four hours on the draft notice, but that includes testing the line after repairs."
          },
          {
            "speaker": 1,
            "text": "Will taps be usable during testing? If not, it's better to tell residents when they can rely on water again."
          }
        ]
      },
      {
        "id": "service-notice-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "The engineer estimates midday, although last time testing found a fault and took an extra hour. We should give an update at eleven rather than guarantee restoration by noon."
          },
          {
            "speaker": 1,
            "text": "Agreed. The clinic and the two daycare centres should get a direct call today. If they plan around a broad public notice, they may not realise their street is included."
          }
        ]
      },
      {
        "id": "service-notice-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll put the street list and a service update link on the notice. Can you call those three sites before the public alert goes out?"
          },
          {
            "speaker": 1,
            "text": "I'll call them and ask whether they need help identifying an alternative water supply. Then I'll tell the communications team to schedule the eleven o'clock update."
          }
        ]
      },
      {
        "id": "service-notice-4",
        "title": "Confirming the details",
        "turns": [
          {
            "speaker": 0,
            "text": "Some residents subscribed only to text alerts. Should the update link be enough for them?"
          },
          {
            "speaker": 1,
            "text": "Put the affected zone and the update time in the text itself. Keep the full street list online, but include a telephone number for anyone without internet access."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "Why is the restoration time uncertain?",
        "options": [
          "The eastern zone includes unlisted streets.",
          "Testing can reveal a fault that extends the work.",
          "The repair team has not chosen a date.",
          "The clinic has requested a longer shutdown."
        ],
        "answer": 1,
        "explanation": "A previous test discovered a fault, delaying restoration."
      },
      {
        "id": "q2",
        "prompt": "What will the public announcement promise?",
        "options": [
          "Water will always return by midday.",
          "Engineers will finish the repair by eleven.",
          "Daycare centres will be excluded from the outage.",
          "Residents will receive an update at eleven."
        ],
        "answer": 3,
        "explanation": "They choose a scheduled update instead of a guaranteed restoration time."
      },
      {
        "id": "q3",
        "prompt": "Why will certain sites get direct calls?",
        "options": [
          "The clinic controls the line testing schedule.",
          "They need to translate the notice for all residents.",
          "They may not realise the general notice includes their street.",
          "The street list will be kept private until Tuesday."
        ],
        "answer": 2,
        "explanation": "The calls make the shutdown and its relevance clear to those sites."
      },
      {
        "id": "q4",
        "prompt": "What will Rafi ask during the calls?",
        "options": [
          "Whether they can finish their water use by eleven.",
          "Whether they are willing to post the street list.",
          "Whether they want an engineer to change the zone.",
          "Whether they need help finding an alternative water supply."
        ],
        "answer": 3,
        "explanation": "Rafi offers help identifying an alternative supply."
      },
      {
        "id": "q5",
        "prompt": "How will residents without internet access get more detail?",
        "options": [
          "Wait for a direct call from the clinic.",
          "Call the number included in the text alert.",
          "Read the entire street list in the text alert.",
          "Visit the engineering team before Tuesday."
        ],
        "answer": 1,
        "explanation": "Rafi asks for a telephone number in the text; the full street list stays online."
      }
    ],
    "summaryPoints": [
      "The eastern zone faces a Tuesday shutdown, with testing making restoration time uncertain.",
      "The notice will list affected streets and promise an update at eleven rather than water by noon.",
      "The clinic and two daycare centres will be called directly and offered help planning an alternative supply.",
      "The text itself gives the affected zone, update time and a phone number for people without internet access."
    ]
  },
  {
    "id": "evening-course",
    "title": "Choosing a professional course",
    "context": "A colleague helps another weigh two evening training options.",
    "level": "B2",
    "speakers": [
      "Sana",
      "Drew"
    ],
    "objectives": [
      "Identify personal decision criteria",
      "Explain how new information changes a choice"
    ],
    "segments": [
      {
        "id": "evening-course-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "I can apply for a short project management course or a longer certificate. The certificate looks more impressive, but the classes overlap with our Wednesday handover."
          },
          {
            "speaker": 1,
            "text": "Does your team actually need the certificate? The project you start in February sounds like it needs a few skills quickly."
          }
        ]
      },
      {
        "id": "evening-course-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "True. The short course covers estimates and milestones before February, but it doesn't include a final project. I was hoping to leave with something I could show a manager."
          },
          {
            "speaker": 1,
            "text": "Could you use your February work as a portfolio piece? A practical plan from your own team might be easier to explain than a classroom case study."
          }
        ]
      },
      {
        "id": "evening-course-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll do the short course and ask the project lead to review my first plan with me. If I want a formal qualification later, I can revisit the certificate after the handover period ends."
          },
          {
            "speaker": 1,
            "text": "That should also show you which topics you want to study in more depth when you next have time."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "What is the main scheduling problem with the certificate?",
        "options": [
          "It starts after the team has completed its work.",
          "The evening classes conflict with a Wednesday handover.",
          "The application closes before their next meeting.",
          "Its exam overlaps with the February project launch."
        ],
        "answer": 1,
        "explanation": "Sana says the certificate clashes with the Wednesday handover."
      },
      {
        "id": "q2",
        "prompt": "What initially makes Sana hesitant about the short course?",
        "options": [
          "It has no final project to show a manager.",
          "There is no tutor for the first session.",
          "It requires planning a handover instead of doing project work.",
          "It doesn't cover estimates and milestones."
        ],
        "answer": 0,
        "explanation": "Sana wants a concrete piece of work for a portfolio."
      },
      {
        "id": "q3",
        "prompt": "How does Drew suggest filling the gap?",
        "options": [
          "Turn work on the February project into a portfolio piece.",
          "Present a classmate's case study to the team.",
          "Extend the short course by an extra term.",
          "Ask for an earlier certificate session."
        ],
        "answer": 0,
        "explanation": "Drew proposes using real work that Sana can explain."
      },
      {
        "id": "q4",
        "prompt": "What does Sana decide about the certificate?",
        "options": [
          "Apply immediately and rearrange the handover.",
          "Reject it because managers cannot verify it.",
          "Complete it before starting the first plan.",
          "Consider it again after the handover period."
        ],
        "answer": 3,
        "explanation": "The certificate remains a later option once scheduling is easier."
      }
    ],
    "summaryPoints": [
      "The certificate conflicts with handover and the short course suits immediate February skills.",
      "A February project plan can replace a course project as portfolio evidence.",
      "Sana chooses the short course, seeks review of the plan, and may revisit the certificate later."
    ]
  },
  {
    "id": "archive-exhibit",
    "title": "Selecting material for an archive exhibit",
    "context": "An archivist and a student discuss an exhibit about the city's changing market.",
    "level": "C1",
    "speakers": [
      "Yara",
      "Felix"
    ],
    "objectives": [
      "Separate available evidence from interpretation",
      "Identify the rationale for an exhibit choice"
    ],
    "segments": [
      {
        "id": "archive-exhibit-1",
        "title": "Getting started",
        "turns": [
          {
            "speaker": 0,
            "text": "The older market photographs mostly show traders on opening day. If we display only those, visitors may think the crowds we see were normal."
          },
          {
            "speaker": 1,
            "text": "You're right. The permit records give us quieter days, but the records list stall holders, not customers. Neither source tells us exactly how busy an ordinary day was."
          }
        ]
      },
      {
        "id": "archive-exhibit-2",
        "title": "Considering the options",
        "turns": [
          {
            "speaker": 0,
            "text": "One option is to pair an opening photograph with excerpts from traders' interviews. They mention rainy weekdays and the places people went when the square was crowded."
          },
          {
            "speaker": 1,
            "text": "That would make the contrast visible. We'd need to mark the interviews as recollections recorded years later, and avoid implying that every trader remembered the same thing."
          }
        ]
      },
      {
        "id": "archive-exhibit-3",
        "title": "Making a decision",
        "turns": [
          {
            "speaker": 0,
            "text": "I'll use two contrasting extracts and label when they were recorded. The permit list can go beside them to show the range of stalls, without being presented as attendance data."
          },
          {
            "speaker": 1,
            "text": "Good. I'll check permission for those two excerpts before you finalise the captions. If an excerpt can't be cleared, find another about the same issue rather than removing the contrast."
          }
        ]
      },
      {
        "id": "archive-exhibit-4",
        "title": "Confirming the details",
        "turns": [
          {
            "speaker": 0,
            "text": "The larger photo would leave enough room for a single caption. Shall I put the sources and dates together on one label?"
          },
          {
            "speaker": 1,
            "text": "Use separate headings for the photograph and the interviews. Otherwise readers may think the recorded memories were collected at the moment the photo was taken."
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "q1",
        "prompt": "What impression might the photographs alone create?",
        "options": [
          "Customers stopped visiting when permits changed.",
          "The same stalls occupied the square every day.",
          "The market was crowded on ordinary days too.",
          "The market was rarely photographed on opening day."
        ],
        "answer": 2,
        "explanation": "Opening-day crowds may be mistaken for normal attendance."
      },
      {
        "id": "q2",
        "prompt": "What can permit records legitimately show in the exhibit?",
        "options": [
          "How many customers visited on weekdays.",
          "Whether individual traders remembered the same weather.",
          "The range of stalls represented.",
          "The busiest route through the square."
        ],
        "answer": 2,
        "explanation": "The records list stall holders and can describe trade, not customer traffic."
      },
      {
        "id": "q3",
        "prompt": "Why date the interviews on the labels?",
        "options": [
          "The speakers were describing different markets.",
          "Visitors need to know which permits had expired.",
          "They are later recollections and should be understood as such.",
          "They were recorded before the opening photographs were taken."
        ],
        "answer": 2,
        "explanation": "The timing puts the retrospective accounts in context."
      },
      {
        "id": "q4",
        "prompt": "What will they do if permission for an extract is refused?",
        "options": [
          "Substitute a second photograph of the opening day.",
          "Use the original excerpt without a caption.",
          "Find an alternative on the same issue to preserve contrast.",
          "Remove both interviews from the exhibit."
        ],
        "answer": 2,
        "explanation": "Felix wants to retain the contrast using an authorised substitute."
      },
      {
        "id": "q5",
        "prompt": "Why does Felix prefer separate headings?",
        "options": [
          "To make room for the individual names on the permits.",
          "To keep the interview extracts out of the main display.",
          "To avoid implying that the interviews and photograph were made at the same time.",
          "To draw more attention to the photo than to the interviews."
        ],
        "answer": 2,
        "explanation": "Separate headings make the different dates and kinds of evidence easier to distinguish."
      }
    ],
    "summaryPoints": [
      "Opening photos misrepresent typical crowds if shown alone, and permits do not record visitors.",
      "The exhibit will combine a photo, dated contrasting interview recollections and permits showing stall range.",
      "Felix will clear permission and replace any unavailable excerpt with one that preserves the comparison.",
      "Separate labels make it clear that the photograph and later interviews come from different times."
    ]
  }
];
