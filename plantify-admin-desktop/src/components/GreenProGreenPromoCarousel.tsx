const referenceImage =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-DPqNiSV8ElcjOIthfBMgBuz6H2d3yW.png'

export default function GreenerPakistanCard({
  eyebrow = 'Grow a greener future',
  title = 'Grow More',
  subtitle = 'Greener Pakistan',
  description = 'Together we can make Pakistan greener and healthier.',
  buttonText = 'Learn More',
  image = referenceImage,
  href = '#learn-more',
}) {
  return (
    <article className="relative isolate flex w-full max-w-[560px] items-center overflow-hidden rounded-2xl border border-[#dce9d0] bg-[#d9ebc9] p-6 shadow-[0_18px_50px_-28px_rgba(38,78,34,0.35)] sm:min-h-[220px] sm:pl-[220px]">
      <img
        src={image}
        alt="Potted green plant"
        className="absolute inset-y-0 left-0 -z-10 h-full w-[28%] object-cover object-left sm:w-[155px]"
      />
      <div className="absolute inset-y-0 left-0 -z-10 w-[48%] bg-gradient-to-r from-transparent via-[#d9ebc9]/20 to-[#d9ebc9] sm:w-[230px]" />
      <div className="ml-auto w-[58%] sm:w-full">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#27713c]">
          {eyebrow}
        </p>
        <h1 className="text-balance text-xl font-extrabold leading-tight tracking-[-0.04em] text-[#172a1d] sm:text-[28px]">
          {title}
          <br />
          {subtitle}
        </h1>
        <p className="mt-3 max-w-[270px] text-sm leading-6 text-[#334b39]">
          {description}
        </p>
        <a
          href={href}
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#15803d] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#126b34] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532d] focus-visible:ring-offset-2"
        >
          {buttonText}
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </article>
  )
}
