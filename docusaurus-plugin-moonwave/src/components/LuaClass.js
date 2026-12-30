import { ThemeClassNames, useWindowSize } from "@docusaurus/theme-common"
import DocSidebar from "@theme/DocSidebar"
import Heading from "@theme/Heading"
import IconArrow from "@theme/Icon/Arrow"
import Layout from "@theme/Layout"
import TOC from "@theme/TOC"
import TOCCollapsible from "@theme/TOCCollapsible"
import clsx from "clsx"
import {
  createContext,
  default as React,
  useCallback,
  useEffect,
  useState,
} from "react"
import {
  apiTableOfContents,
  groupApiMembers,
  sectionNames,
} from "../apiCategories.js"
import Admonition from "./Admonition.js"
import Badge from "./Badge.js"
import ClassMember from "./ClassMember.js"
import LuaFunction from "./LuaFunction.js"
import LuaProp from "./LuaProp.js"
import LuaTypeDef from "./LuaTypeDef.js"
import Markdown from "./Markdown.js"
import styles from "./styles.module.css"
import Tag from "./Tag.js"

const components = {
  types: LuaTypeDef,
  properties: LuaProp,
  functions: LuaFunction,
}

const breakCapitalWords = (text) =>
  text
    .replace(/([A-Z])/g, " $1")
    .trim()
    .split(" ")

const ClassSection = ({
  luaClassName,
  section,
  sourceUrl,
  extraTypes,
  skipMembers,
}) => {
  const Component = components[section.id]
  const rendered = new Set(skipMembers)
  return (
    <>
      <Heading as="h2" id={section.id}>
        {section.label}
      </Heading>
      {section.groups.map((group) => (
        <React.Fragment key={group.id || ""}>
          {group.id && (
            <Heading as="h3" id={group.id}>
              {group.label}
            </Heading>
          )}
          {group.members.map((member, key) => {
            // A multiply tagged member or inlined type already has its own target.
            if (rendered.has(member)) {
              return (
                <p key={key}>
                  <a href={`#${member.name}`}>{member.name}</a>
                </p>
              )
            }
            rendered.add(member)
            return (
              <ClassMember
                key={key}
                luaClassName={luaClassName}
                {...member}
                headingLevel={group.id ? "h4" : "h3"}
                sourceUrl={sourceUrl}
              >
                <Component
                  luaClassName={luaClassName}
                  {...member}
                  extraTypes={extraTypes.get(member)}
                />
              </ClassMember>
            )
          })}
        </React.Fragment>
      ))}
    </>
  )
}

const PrivateToggle = ({ showPrivate, setShowPrivate }) => (
  <label className={styles.privateToggle}>
    <span className={styles.privateCheckboxContainer}>
      <input
        className={styles.privateCheckboxInternal}
        type="checkbox"
        name="checkbox"
        onChange={(event) => {
          setShowPrivate(event.currentTarget.checked)
          event.currentTarget.checked
            ? localStorage.setItem("showPrivate", "true")
            : localStorage.removeItem("showPrivate")
        }}
        checked={showPrivate}
      />
      <span className={styles.privateCheckboxControl}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
        >
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            d="M4 11.91l5.37 5.37L19.79 5.59"
          />
        </svg>
      </span>
    </span>
    <span className={styles.privateCheckboxLabel}>Show Private</span>
  </label>
)

export const TypeLinksContext = createContext()

export default function LuaClass({
  luaClass: rawLuaClass,
  sidebarClassNames,
  typeLinks,
  options,
}) {
  const [showPrivate, setShowPrivate] = useState(false)
  const [alreadyScrolledIntoView, setAlreadyScrolledIntoView] = useState(false)
  const anyPrivateMembers = sectionNames.some((section) =>
    rawLuaClass[section].some((member) => member.private && !member.ignore)
  )

  useEffect(() => {
    setShowPrivate(localStorage.getItem("showPrivate") ? true : false)
  }, [])

  useEffect(() => {
    if (showPrivate) return

    const hash = window.location.hash.slice(1)

    if (!hash || document.getElementById(hash)) return

    // A link to a private-only category should reveal it just like a private member.
    const privateMembers = Object.fromEntries(
      sectionNames.map((section) => [
        section,
        rawLuaClass[section].filter((member) => member.private && !member.ignore),
      ])
    )
    const sections = groupApiMembers(
      rawLuaClass,
      privateMembers,
      options.apiCategories
    )
    const privateToc = apiTableOfContents(rawLuaClass.name, sections)
    if (privateToc.some((item) => item.id === hash)) {
      setShowPrivate(true)
    }
  }, [])

  useEffect(() => {
    if (!showPrivate || alreadyScrolledIntoView) return

    const element = document.getElementById(window.location.hash.slice(1))

    if (element) {
      element.scrollIntoView()
      setAlreadyScrolledIntoView(true)
    }
  }, [showPrivate])

  const [hiddenSidebar, setHiddenSidebar] = useState(false)
  const toggleSidebar = useCallback(() => {
    setHiddenSidebar(!hiddenSidebar)
  }, [hiddenSidebar])

  const luaClass = { ...rawLuaClass }

  // Sort LuaClass body members
  sectionNames.forEach((section) => {
    luaClass[section] = rawLuaClass[section]
      .filter((member) => !member.ignore)
      .filter((member) => !member.private || showPrivate)
      .sort((memberA, memberB) => {
        if (!memberA.deprecated && memberB.deprecated) {
          return -1
        } else if (memberA.deprecated && !memberB.deprecated) {
          return 1
        } else {
          if (
            memberA.function_type === "static" &&
            memberB.function_type === "method"
          ) {
            return -1
          } else if (
            memberA.function_type === "method" &&
            memberB.function_type === "static"
          ) {
            return 1
          }
          return 0
        }
      })
  })

  const extraTypes = new Map()
  const skipMembers = new Set()
  const typeOccurrences = new Map()

  for (const type of luaClass.types) {
    if (type.desc.length > 0) {
      continue
    }

    for (const fn of luaClass.functions) {
      if (
        [...fn.params, ...fn.returns].some(({ lua_type }) =>
          lua_type.includes(type.name)
        )
      ) {
        if (typeOccurrences.has(type)) {
          typeOccurrences.set(type, null)
        } else {
          typeOccurrences.set(type, fn)
        }
      }
    }
  }

  for (const [type, fn] of typeOccurrences) {
    if (!fn) {
      continue
    }

    const types = extraTypes.get(fn) || []
    extraTypes.set(fn, types)

    types.push(type)
    skipMembers.add(type)
  }

  const sections = groupApiMembers(rawLuaClass, luaClass, options.apiCategories)
  const tocData = apiTableOfContents(luaClass.name, sections)
  const windowSize = useWindowSize()

  const tocMinHeadingLevel = 2 // Must be between 2 and 6 and lower or equal to the max value.
  const tocMaxHeadingLevel = 6 // Must be an integer between 2 and 6.
  const canRenderTOC = tocData && tocData.length > 0

  const renderTocDesktop =
    canRenderTOC && (windowSize === "desktop" || windowSize === "ssr")

  return (
    <Layout
      title={luaClass.name}
      description={luaClass.desc}
      wrapperClassName={clsx(styles.docPageContainer)}
    >
      <div className={clsx(styles.docPage)}>
        <div
          className={clsx(styles.docSidebarContainer, {
            [styles.docSidebarContainerHidden]: hiddenSidebar,
          })}
        >
          <DocSidebar
            path={`/api/${luaClass.name}`}
            sidebar={sidebarClassNames}
            isHidden={hiddenSidebar}
            onCollapse={toggleSidebar}
          />
          {hiddenSidebar && (
            <div
              className={styles.collapsedDocSidebar}
              title={"Expand Sidebar"}
              aria-label={"Expand Sidebar"}
              tabIndex={0}
              role="button"
              onKeyDown={toggleSidebar}
              onClick={toggleSidebar}
            >
              <IconArrow className={styles.expandSidebarButtonIcon} />
            </div>
          )}
        </div>

        <main
          className={clsx(
            styles.docMainContainer,
            hiddenSidebar ? styles.docMainContainerEnhanced : ""
          )}
        >
          <div className={clsx("container padding-vert--lg")}>
            <div className="row">
              <div className={`col ${styles.docItemCol}`}>
                <div className={styles.docItemContainer}>
                  <article>
                    <TypeLinksContext.Provider value={typeLinks}>
                      <div className={styles.member + " markdown"}>
                        {canRenderTOC && (
                          <TOCCollapsible
                            toc={tocData}
                            minHeadingLevel={tocMinHeadingLevel}
                            maxHeadingLevel={tocMaxHeadingLevel}
                            className={clsx(
                              ThemeClassNames.docs.docTocMobile,
                              styles.tocMobile
                            )}
                          />
                        )}

                        <header>
                          <h1
                            className={styles.docTitle}
                            style={{
                              textDecoration: luaClass.deprecated
                                ? "line-through"
                                : "none",
                            }}
                          >
                            {breakCapitalWords(luaClass.name).map(
                              (capitalWord, i) => (
                                <span
                                  key={`${capitalWord}+${i}`}
                                  style={{ display: "inline-block" }}
                                >
                                  {capitalWord}
                                </span>
                              )
                            )}
                          </h1>
                          <div className={clsx(styles.luaClassTags)}>
                            {luaClass.realm?.map((realm) => (
                              <Badge key={realm} label={realm} />
                            ))}
                            {luaClass.private && <Badge label="Private" />}
                            {luaClass.tags?.map((tag) => (
                              <Tag key={tag} label={tag} />
                            ))}
                          </div>

                          {anyPrivateMembers && (
                            <PrivateToggle
                              showPrivate={showPrivate}
                              setShowPrivate={setShowPrivate}
                            />
                          )}

                          {luaClass.deprecated && (
                            <Admonition
                              variation="caution"
                              title={`This was deprecated in ${luaClass.deprecated.version}`}
                            >
                              {luaClass.deprecated.desc ||
                                "This item is deprecated. Do not use it for new work. "}
                            </Admonition>
                          )}

                          <Markdown content={luaClass.desc} />
                        </header>

                        {sections.map((section) => (
                          <ClassSection
                            key={section.id}
                            luaClassName={luaClass.name}
                            section={section}
                            sourceUrl={options.sourceUrl}
                            skipMembers={skipMembers}
                            extraTypes={extraTypes}
                          />
                        ))}
                      </div>
                    </TypeLinksContext.Provider>
                  </article>
                </div>

                <details>
                  <summary>Show raw api</summary>
                  <pre
                    style={{
                      maxWidth: "100%",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {JSON.stringify(rawLuaClass, null, 4)}
                  </pre>
                </details>
              </div>
              {renderTocDesktop && (
                <div className="col col--3">
                  <TOC
                    toc={tocData}
                    minHeadingLevel={tocMinHeadingLevel}
                    maxHeadingLevel={tocMaxHeadingLevel}
                  />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </Layout>
  )
}
